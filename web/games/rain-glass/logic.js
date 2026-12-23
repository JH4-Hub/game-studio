// 빗방울 유리창 — 규칙 (DOM 없음. 브라우저와 Node 가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RainGlassLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const W = 360, H = 520, SILL = 496, START_Y = 28, R_K = 3.2;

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
  const radius = (m) => R_K * Math.sqrt(m);

  function newRun(P, seed) {
    const rand = makeRng(seed);
    const drops = [];
    let tries = 0;
    while (drops.length < P.drops && tries++ < 4000) {
      const y = 70 + rand() * (SILL - 100);
      const depth = (y - 60) / (SILL - 100);
      const m = P.m0 * (P.smallMass + P.bigMass * Math.pow(depth, 1.5)) * (0.6 + 0.8 * rand());
      const r = radius(m), x = 18 + rand() * (W - 36);
      if (drops.some((d) => Math.hypot(d.x - x, d.y - y) < d.r + r + 8)) continue;
      if (Math.hypot(x - W / 2, y - START_Y) < r + 40) continue;
      const slow = rand() < (P.slowFrac || 0);
      drops.push({ x, y, m, r, alive: true, kind: slow ? 'slow' : 'norm' });
    }
    const wipers = [];
    let at = P.wiperAt; // 뒤로 갈수록 간격이 좁아짐 (24 → 46 → 60초)
    for (let i = 0; i < P.wipers; i++) {
      const gapX = 20 + rand() * (W - 40 - P.gapW);
      if (i > 0) at += Math.max(6, P.wiperEvery - (i - 1) * (P.wiperTighten || 0));
      wipers.push({ at, gapX, gapW: P.gapW, y: -30, state: 'wait' });
    }
    return { P, seed, t: 0, x: W / 2, y: START_Y, m: P.m0, target: W / 2, drops, wipers,
      rand2: makeRng(seed + 7919), slowLeft: 0, eaten: 0, bestEat: 0, over: null, trail: [] };
  }

  const speedOf = (s) => (s.P.vBase + s.P.vGrow * Math.max(0, Math.log2(s.m / s.P.m0))) * (s.slowLeft > 0 ? (s.P.slowMul || 1) : 1);
  function setTarget(s, x) { s.target = Math.max(10, Math.min(W - 10, x)); }
  const inGap = (w, x) => x >= w.gapX && x <= w.gapX + w.gapW;

  // 와이퍼가 지난 뒤, 내 아래쪽에 작은 방울 몇 개를 새로 내려보냄 (중반 먹을 거리 보충)
  function refill(s, ev) {
    const P = s.P, n = P.refillN || 0; let added = 0, tries = 0;
    while (added < n && tries++ < 200) {
      const y = s.y + 60 + s.rand2() * 160, m = s.m * (P.refillMass || 0.18) * (0.7 + 0.6 * s.rand2()), r = radius(m), x = 18 + s.rand2() * (W - 36);
      if (y > SILL - 40) continue;
      if (s.drops.some((d) => d.alive && Math.hypot(d.x - x, d.y - y) < d.r + r + 8)) continue;
      s.drops.push({ x, y, m, r, alive: true, kind: 'norm' }); added++;
    }
    if (added) ev.push({ type: 'refill', n: added });
  }

  // dt 초만큼 진행. 일어난 일을 events 로 돌려줌: eat / swallowed / arrive / warn / wipe
  function step(s, dt) {
    const ev = [], P = s.P;
    if (s.over) return ev;
    s.t += dt;
    if (s.slowLeft > 0) s.slowLeft = Math.max(0, s.slowLeft - dt);
    const dx = s.target - s.x, mv = P.lateral * dt;
    s.x += Math.abs(dx) <= mv ? dx : Math.sign(dx) * mv;
    s.y += speedOf(s) * dt;
    if (s.trail.length === 0 || s.y - s.trail[s.trail.length - 1].y > 4) s.trail.push({ x: s.x, y: s.y, r: radius(s.m) });

    for (const w of s.wipers) {
      if (w.state === 'wait' && s.t >= w.at - P.warnSec) { w.state = 'warn'; ev.push({ type: 'warn', wiper: w }); }
      if (w.state === 'warn' && s.t >= w.at) { w.state = 'sweep'; w.y = -30; }
      if (w.state === 'sweep') {
        const from = w.y; w.y += P.sweepSpeed * dt;
        let hit = 0;
        for (const d of s.drops) if (d.alive && d.y > from && d.y <= w.y && !inGap(w, d.x)) {
          d.m *= P.wiperKeep; d.r = radius(d.m); hit++;
          if (d.m < 1.2) d.alive = false;
        }
        if (s.y > from && s.y <= w.y) {
          const safe = inGap(w, s.x);
          if (!safe) { s.m = Math.max(P.m0 * 0.5, s.m * P.wiperKeep); }
          else if (P.gapBonus) s.m *= 1 + P.gapBonus; // 틈 보너스
          ev.push({ type: 'wipe', safe, hit, bonus: safe && P.gapBonus ? P.gapBonus : 0 });
        }
        if (w.y > H + 20) { w.state = 'done'; refill(s, ev); }
      }
    }

    const rp = radius(s.m);
    for (const d of s.drops) {
      if (!d.alive) continue;
      if (Math.hypot(d.x - s.x, d.y - s.y) < (rp + d.r) * P.touch) {
        if (d.m < s.m) {
          d.alive = false; const slow = d.kind === 'slow'; const gain = d.m * P.eatGain * (slow ? P.slowGain : 1);
          if (slow) s.slowLeft = P.slowSec; s.m += gain; s.eaten++;
          s.bestEat = Math.max(s.bestEat, d.m);
          ev.push({ type: 'eat', gain, slow, big: !slow && d.m >= s.m * 0.45, x: d.x, y: d.y });
        } else {
          s.over = 'swallowed'; ev.push({ type: 'swallowed', x: d.x, y: d.y, m: d.m }); return ev;
        }
      }
    }
    if (s.y + radius(s.m) * 0.4 >= SILL) { s.over = 'arrive'; ev.push({ type: 'arrive' }); }
    return ev;
  }
  // 점수 = 끝났을 때의 크기. 삼켜지면 반으로
  function score(s) { return Math.round(s.m * (s.over === 'swallowed' ? s.P.swallowKeep : 1)); }

  return { W, H, SILL, START_Y, makeRng, paramsFrom, radius, newRun, setTarget, step, speedOf, score };
});
