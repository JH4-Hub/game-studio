// 녹는 빙수 수레 — 게임 규칙 (화면과 분리: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShavedIceLogic = factory();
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

  // 날씨: 녹는 속도·손님 수 배수
  const WEATHER = {
    sunny: { id: 'sunny', melt: 1, crowd: 1 },
    heat: { id: 'heat', melt: 1.3, crowd: 1.25 },
    rain: { id: 'rain', melt: 0.7, crowd: 0.7 },
  };
  const WEATHER_IDS = ['sunny', 'heat', 'rain'];
  // 같은 날짜 → 같은 씨앗 (오늘의 판)
  function seedOfDate(str) {
    let h = 2166136261;
    for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return h & 0x7fffffff;
  }
  // 같은 날짜 → 같은 날씨 ('2026-12-10' 같은 문자열)
  function weatherOfDate(str) {
    let h = 0;
    for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return WEATHER_IDS[h % 3];
  }

  // 가게 정비 카드. cost 는 기본값(P.costMul · 이미 산 횟수로 비싸짐)
  const CARDS = {
    truck:  { cost: 28, icon: 'truck' },
    shade:  { cost: 30, icon: 'shade' },
    syrup:  { cost: 30, icon: 'syrup' },
    sharp:  { cost: 28, icon: 'blade' },
    sign:   { cost: 26, icon: 'sign' },
    cooler: { cost: 34, icon: 'cooler' },
    flyer:  { cost: 26, icon: 'flyer' },
    bag:    { cost: 12, icon: 'bag' },
    tray:   { cost: 36, icon: 'tray' },
  };
  const CARD_IDS = Object.keys(CARDS);
  // 조합 시너지: [카드A, 카드B, 문구키]
  const SYNERGY = [
    ['shade', 'cooler', 'synShade'],
    ['syrup', 'flyer', 'synSyrup'],
  ];


  // 오늘의 주문표: 날짜로 정한 목표 3개 (재화·보상 없이 체크만)
  function dailyOrders(dateStr) {
    const r = makeRng(seedOfDate('orders' + dateStr));
    const pool = [
      () => ({ key: 'vip', n: 4 + Math.floor(r() * 3) }),
      () => ({ key: 'gold', n: 1 + Math.floor(r() * 2) }),
      () => ({ key: 'loss', n: 2000 + 500 * Math.floor(r() * 5) }),
      () => ({ key: 'combo', n: 3 + 3 * Math.floor(r() * 2) }),
    ];
    const order = [];
    while (order.length < 3) order.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return order.map((f) => f());
  }
  function ordersDone(s, orders) {
    return orders.map((o) => o.key === 'vip' ? s.vipServed >= o.n : o.key === 'gold' ? s.goldHit >= o.n : o.key === 'combo' ? s.comboBest >= o.n : s.missLoss <= o.n);
  }

  function newRun(P, seed, weather) {
    const w = WEATHER[weather] || WEATHER.sunny;
    return {
      P, seed, rand: makeRng(seed), shopRand: makeRng((seed ^ 0x5bd1e995) >>> 0), weather: w,
      t: 0, phase: 'play', nextShop: P.shopEvery,
      ice: P.startIce, restock: 0,
      money: 0, bowls: 0, street: 0, lost: 0, melted: 0, vipServed: 0,
      nextGold: P.goldEvery, goldSpawned: 0, goldHit: 0, goldMissed: 0, biggest: 0, missLoss: 0,
      combo: 0, comboBest: 0, comboReady: false, comboHits: 0, comboBroke: false,
      queue: [], arriveAcc: 0,
      owned: {}, skipUntil: 0, skips: 0, offer: [], shopNo: 0, log: [], bestMoneyMark: 0,
    };
  }

  const own = (s, id) => s.owned[id] || 0;
  // 같은 카드 2장 이상 → 한 단계 위 카드(진화): 효과가 upBonus 장만큼 더 붙는다
  const evolved = (s, id) => own(s, id) >= 2;
  const eff = (s, id) => own(s, id) + (evolved(s, id) ? s.P.upBonus : 0);

  function mods(s) {
    const P = s.P;
    let melt = 1, price = 1, arrive = 1, iceCost = 1, vip = P.vipChance, cap = P.iceCap;
    melt *= Math.pow(P.shadeMelt, eff(s, 'shade'));
    melt *= Math.pow(P.coolerMelt, eff(s, 'cooler'));
    if (own(s, 'shade') && own(s, 'cooler')) melt *= P.synShadeMelt;
    if (s.t < s.skipUntil) melt *= P.skipMelt; // 카드를 안 사고 넘긴 뒤 한동안 덜 녹음
    price *= Math.pow(P.syrupPrice, eff(s, 'syrup'));
    arrive *= Math.pow(P.signArrive, eff(s, 'sign'));
    iceCost *= Math.pow(P.sharpCost, eff(s, 'sharp'));
    vip += P.flyerVip * eff(s, 'flyer');
    cap += P.trayCap * eff(s, 'tray');
    let vipPay = P.vipPay;
    if (own(s, 'syrup') && own(s, 'flyer')) vipPay += P.synSyrupPay;
    return { melt, price, arrive, iceCost, vip: Math.min(0.8, vip), vipPay, cap };
  }

  function heat(s) { return 1 + s.P.heatGrowth * Math.min(1, s.t / s.P.duration); }
  function meltRate(s) { return s.P.meltBase * heat(s) * s.weather.melt * mods(s).melt; }
  function arriveRate(s) { return s.P.arriveBase * (1 + s.P.crowdGrowth * Math.min(1, s.t / s.P.duration)) * s.weather.crowd * mods(s).arrive; }
  const bowlIce = (s) => s.P.bowlIce * mods(s).iceCost;
  const bowlPrice = (s) => s.P.price * mods(s).price;

  // 한 그릇 이하만 남음 (곧 바닥) — 화면에서 붉게 깜빡임
  const lowIce = (s) => s.ice >= bowlIce(s) && s.ice < bowlIce(s) * 2;

  // 손님·녹기·새 얼음 (0.1초 단위로 쪼개 계산)
  function step(s, dt) {
    const P = s.P, m = mods(s);
    // 얼음 녹기
    if (s.ice > 0) {
      const lost = Math.min(s.ice, meltRate(s) * dt);
      s.ice -= lost; s.melted += lost;
    }
    if (s.ice < bowlIce(s)) {
      // 한 그릇도 못 갈 만큼 남으면 장사 멈춤 → 새 얼음 기다림
      if (s.restock <= 0) s.restock = P.restockDelay;
      s.restock -= dt;
      if (s.restock <= 0) { s.ice = Math.min(m.cap, s.ice + P.restockIce); s.restock = 0; }
    }
    // 금빛 손님: 줄 끝에 와서 goldSecs 안에 눌러야 값이 goldMul 배 (못 누르면 그냥 떠남)
    for (const c of s.queue) if (c.gold) c.left -= dt;
    if (s.queue.some((c) => c.gold && c.left <= 0)) {
      s.queue = s.queue.filter((c, i) => {
        if (!(c.gold && c.left <= 0)) return true;
        s.combo = 0; s.comboReady = false; s.comboBroke = true; s.goldMissed++; s.missLoss += Math.round(bowlPrice(s) * P.goldMul);
        (s.gone = s.gone || []).push({ vip: false, gold: true, i });
        return false;
      });
    }
    if (s.t >= s.nextGold - 1e-9) {
      s.nextGold += P.goldEvery;
      s.queue.push({ vip: false, gold: true, wait: 0, left: P.goldSecs }); s.goldSpawned++;
    }
    // 손님
    s.arriveAcc += arriveRate(s) * dt;
    while (s.arriveAcc >= 1) {
      s.arriveAcc -= 1;
      const vip = s.rand() < m.vip; // 줄이 차도 난수는 쓴다 → 같은 씨앗이면 손님 순서 동일
      if (s.queue.filter((c) => !c.gold).length < P.queueMax) s.queue.push({ vip, wait: 0 });
    }
    // 얼음 바닥 멈춤 중에는 손님이 기다려 준다 (줄 유지)
    if (s.ice >= bowlIce(s)) {
      for (const c of s.queue) c.wait += dt;
      const before = s.queue.filter((c) => !c.gold).length;
      s.queue = s.queue.filter((c, i) => {
        if (c.gold) return true;
        const keep = c.wait < (c.vip ? P.patience * 0.7 : P.patience);
        if (!keep) { s.combo = 0; s.comboReady = false; s.comboBroke = true; (s.gone = s.gone || []).push({ vip: !!c.vip, i }); if (c.vip) s.missLoss += Math.round(bowlPrice(s) * m.vipPay); }
        return keep;
      });
      s.lost += before - s.queue.filter((c) => !c.gold).length;
    }
    s.t += dt;
  }

  function tick(s, dt) {
    let left = dt;
    while (left > 1e-9 && s.phase === 'play') {
      const d = Math.min(0.1, left);
      step(s, d); left -= d;
      if (s.t >= s.P.duration - 1e-9) { s.t = s.P.duration; s.phase = 'done'; break; }
      if (s.t >= s.nextShop - 1e-9) { openShop(s); break; }
    }
    return s;
  }

  // 탭 = 한 그릇 갈기. 결과 {ok, gain, vip, street, reason}
  // idx = 줄에서 직접 고른 손님 번호 (없으면 맨 앞)
  function tap(s, idx) {
    if (s.phase !== 'play') return { ok: false, reason: 'phase' };
    const need = bowlIce(s);
    if (s.ice < need) return { ok: false, reason: 'empty' };
    s.ice -= need;
    const m = mods(s);
    let k = Number.isInteger(idx) && idx >= 0 && idx < s.queue.length ? idx : s.queue.findIndex((q) => !q.gold); // 금빛 손님은 직접 눌러야 함
    const c = k >= 0 ? s.queue.splice(k, 1)[0] : undefined;
    let gain, street = false;
    let bonus = false, combo = 0;
    if (c) {
      gain = bowlPrice(s) * (c.gold ? s.P.goldMul : c.vip ? m.vipPay : 1); if (c.vip) s.vipServed++; if (c.gold) s.goldHit++;
      if (s.comboReady) { gain *= s.P.comboMul; bonus = true; s.comboReady = false; s.comboHits++; } // 연속 보너스는 한 그릇에만
      s.combo++; if (s.combo > s.comboBest) s.comboBest = s.combo;
      if (s.combo % s.P.comboEvery === 0) s.comboReady = true;
      combo = s.combo;
    } else { gain = bowlPrice(s) * s.P.streetRate; street = true; s.street++; s.combo = 0; s.comboReady = false; s.comboBroke = true; }
    gain = Math.round(gain);
    s.money += gain; s.bowls++; if (gain > s.biggest) s.biggest = gain;
    return { ok: true, gain, vip: !!(c && c.vip), gold: !!(c && c.gold), street, bonus, combo, ready: s.comboReady };
  }

  function costOf(s, id) { return Math.round(CARDS[id].cost * s.P.costMul * (1 + 0.3 * own(s, id)) / 1) ; }

  function openShop(s) {
    s.shopNo++;
    const pool = CARD_IDS.slice(), offer = [];
    while (offer.length < 3) offer.push(pool.splice(Math.floor(s.shopRand() * pool.length), 1)[0]);
    // 하나도 못 사면 막히니까, 가장 싼 카드 한 장은 꼭 끼워 준다
    if (!offer.some((id) => costOf(s, id) <= s.money)) {
      const cheap = CARD_IDS.slice().sort((a, b) => costOf(s, a) - costOf(s, b))[0];
      if (!offer.includes(cheap)) offer[2] = cheap;
    }
    s.offer = offer; s.phase = 'shop';
  }

  // id 를 고르거나(null = 안 사고 넘기기). 결과 {ok, synergy, reason}
  function choose(s, id) {
    if (s.phase !== 'shop') return { ok: false, reason: 'phase' };
    let synergy = null;
    if (id) {
      if (!s.offer.includes(id)) return { ok: false, reason: 'notoffered' };
      const cost = costOf(s, id);
      if (cost > s.money) return { ok: false, reason: 'poor' };
      s.money -= cost;
      s.owned[id] = own(s, id) + 1;
      if (id === 'truck') s.ice = Math.min(mods(s).cap, s.ice + s.P.truckIce * (evolved(s, 'truck') && own(s, 'truck') === 2 ? 1 + s.P.upBonus : 1));
      if (id === 'bag') s.ice = Math.min(mods(s).cap, s.ice + s.P.bagIce * (evolved(s, 'bag') && own(s, 'bag') === 2 ? 1 + s.P.upBonus : 1));
      if (id === 'cooler') s.ice = Math.min(mods(s).cap, s.ice + s.P.coolerIce * (evolved(s, 'cooler') && own(s, 'cooler') === 2 ? 1 + s.P.upBonus : 1));
      for (const [a, b, key] of SYNERGY) if ((id === a || id === b) && own(s, a) && own(s, b) && !s.log.includes(key)) { synergy = key; s.log.push(key); }
    }
    if (!id) { s.skips++; s.skipUntil = s.t + s.P.skipSecs; }
    s.offer = []; s.nextShop += s.P.shopEvery; s.phase = 'play';
    if (s.nextShop >= s.P.duration - 1e-9) s.nextShop = Infinity;
    return { ok: true, skipped: !id, synergy, id: id || null, up: !!(id && own(s, id) === 2) };
  }

  // 산 카드의 누적 효과를 숫자 문구로 (화면 칩용)
  function effectNum(s, id) {
    const P = s.P, e = eff(s, id), pc = (x) => Math.round(x * 100);
    switch (id) {
      case 'shade': return `녹는 속도 -${pc(1 - Math.pow(P.shadeMelt, e))}%`;
      case 'cooler': return `녹는 속도 -${pc(1 - Math.pow(P.coolerMelt, e))}%`;
      case 'syrup': return `값 +${pc(Math.pow(P.syrupPrice, e) - 1)}%`;
      case 'sharp': return `얼음 -${pc(1 - Math.pow(P.sharpCost, e))}%`;
      case 'sign': return `손님 +${pc(Math.pow(P.signArrive, e) - 1)}%`;
      case 'flyer': return `단골 +${pc(P.flyerVip * e)}%p`;
      case 'tray': return `얼음칸 +${Math.round(P.trayCap * e)}`;
      case 'truck': return `얼음 +${Math.round(P.truckIce * own(s, id))}`;
      case 'bag': return `얼음 +${Math.round(P.bagIce * own(s, id))}`;
      default: return '';
    }
  }

  return { dailyOrders, ordersDone, effectNum, makeRng, paramsFrom, WEATHER, weatherOfDate, seedOfDate, CARDS, CARD_IDS, SYNERGY,
    newRun, mods, evolved, heat, meltRate, arriveRate, bowlIce, lowIce, bowlPrice, tick, tap, costOf, openShop, choose, skipActive: (s) => s.t < s.skipUntil };
});
