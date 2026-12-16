// 물수제비 파문 — 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같이 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SkipRippleLogic = factory();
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

  // 월드는 가로 한 줄(x). 돌은 왼쪽에서 오른쪽으로 나아간다.
  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), rand2: makeRng(seed ^ 0x9e3779b9), t: 0, x: 0, power: P.power0,
      phase: 'ready', holding: false, charge: 0, queued: null, fly: null, ripples: [{ x: 0, t0: 0 }],
      things: [], gen: P.firstGap, chain: 0, bestChain: 0, score: 0, hops: 0, lilies: 0, reeds: 0, breaks: 0, bestHop: 0,
      flagRng: makeRng(seed ^ 0x51f15e), flag: null, nextFlag: P.flagFirst, flags: 0, flagPts: 0,
      carp: null, nextCarp: P.carpFirst, windSeed: Math.floor(makeRng(seed ^ 77)() * 2), events: [], why: '' };
    ensureWorld(s);
    return s;
  }

  // 앞쪽 물 위에 연잎·갈대를 미리 깔아 둔다 (돌 위치에만 의존 → 같은 씨앗이면 같은 연못)
  function ensureWorld(s) {
    const P = s.P;
    while (s.gen < s.x + 700) {
      const r = s.rand(), k = Math.min(1, s.gen / P.reedRamp);
      const pReed = P.reedStart + (P.reedEnd - P.reedStart) * k;
      const gap = P.gapMin + s.rand() * (P.gapMax - P.gapMin);
      if (r < P.lilyChance) s.things.push({ kind: 'lily', x: s.gen, w: P.lilyR, used: false });
      else if (r < P.lilyChance + pReed) s.things.push({ kind: 'reed', x: s.gen, w: P.reedW[0] + s.rand() * (P.reedW[1] - P.reedW[0]) });
      s.gen += gap;
    }
    if (s.things.length > 80) s.things = s.things.filter((th) => th.x > s.x - 500);
  }

  const rippleR = (P, age) => P.rippleMax * Math.min(1, Math.max(0, age) / P.rippleLife);
  const multOf = (P, chain) => 1 + P.multStep * Math.min(chain, P.multCap);
  function windNow(s) {
    const P = s.P;
    if (s.t < P.windAt) return 0;
    return ((Math.floor((s.t - P.windAt) / P.windEvery) + s.windSeed) % 2) ? 1 : -1;
  }
  function hopDist(s, charge) {
    const P = s.P, k = Math.min(1, charge / P.chargeMax);
    return (P.hopMin + (P.hopMax - P.hopMin) * k) * (1 + P.windK * windNow(s));
  }
  // 지금 놓으면 어디에 내릴지 (미리보기용)
  function preview(s) { const d = hopDist(s, s.charge); return { d, x: (s.fly ? s.fly.to : s.x) + d }; }
  // 지금 놓으면 착지 때 살아 있는 파문 안일지 (누르는 중 색 표시용). 날아가는 중이면 그 착지 뒤 기준
  function previewInside(s) {
    const P = s.P, d = hopDist(s, s.charge), base = s.fly ? s.fly.to : s.x, t0 = s.fly ? s.fly.t1 : s.t;
    const x = base + d, tl = t0 + P.flyBase + d * P.flyPer;
    const list = s.ripples.map((r) => r).concat(s.fly ? [{ x: s.fly.to, t0: s.fly.t1 }] : []);
    for (const r of list) { const age = tl - r.t0; if (age >= 0 && age < P.rippleLife && Math.abs(x - r.x) <= rippleR(P, age)) return true; }
    return false;
  }
  // 파문 밖이지만 가장자리 nearGap 안이면 true (누르는 중 노랑 '거의!' 표시용)
  function previewNear(s) {
    const P = s.P, d = hopDist(s, s.charge), base = s.fly ? s.fly.to : s.x, t0 = s.fly ? s.fly.t1 : s.t;
    const x = base + d, tl = t0 + P.flyBase + d * P.flyPer;
    const list = s.ripples.map((r) => r).concat(s.fly ? [{ x: s.fly.to, t0: s.fly.t1 }] : []);
    for (const r of list) { const age = tl - r.t0; if (age >= 0 && age < P.rippleLife) { const over = Math.abs(x - r.x) - rippleR(P, age); if (over > 0 && over < P.nearGap) return true; } }
    return false;
  }
  function liveRipples(s, t) { return s.ripples.filter((r) => t - r.t0 < s.P.rippleLife); }
  function stonePos(s) { // 그리기용: 월드 x 와 뜬 높이(0~1)
    if (!s.fly) return { x: s.x, h: 0 };
    const u = Math.min(1, Math.max(0, (s.t - s.fly.t0) / (s.fly.t1 - s.fly.t0)));
    return { x: s.fly.from + (s.fly.to - s.fly.from) * u, h: 4 * u * (1 - u) };
  }
  // 남은 뜀 약 N번: 평균 한 번에 (뜀 비용 + 누르고 나는 동안 줄어드는 힘)
  function hopsLeft(s) {
    const P = s.P, avg = P.hopCost + P.drain * (P.flyBase + 0.5 * (P.hopMin + P.hopMax) * P.flyPer + 0.45);
    return Math.max(0, Math.floor(s.power / avg));
  }
  // 힘이 적을 때 가야 할 가장 가까운 앞쪽 연잎 (없으면 null)
  function lilyHint(s) {
    const P = s.P;
    if (s.phase === 'over' || hopsLeft(s) > P.hintHops) return null;
    const base = s.fly ? s.fly.to : s.x; let best = null;
    for (const th of s.things) if (th.kind === 'lily' && !th.used && th.x > base && (!best || th.x < best.x)) best = th;
    return best;
  }
  const finalLeft = (s) => { const left = s.P.duration - s.t; return s.phase !== 'over' && left > 0 && left <= s.P.finalSec ? Math.ceil(left) : 0; };
  function flagLeft(s) { return s.flag ? Math.max(0, s.flag.until - s.t) : 0; }
  function carpWarnLeft(s) { return s.carp && s.carp.state === 'warn' ? Math.max(0, s.carp.at - s.t) : 0; }

  function press(s) { if (s.phase !== 'over') s.holding = true; }
  function release(s) {
    if (!s.holding) return;
    s.holding = false;
    const c = s.charge; s.charge = 0;
    if (s.phase === 'ready') startHop(s, c);
    else if (s.phase === 'fly') s.queued = c; // 날아가는 중에 뗐으면 내리자마자 뜀
  }
  function startHop(s, charge) {
    const d = hopDist(s, charge), dur = s.P.flyBase + d * s.P.flyPer;
    s.power -= s.P.hopCost;
    s.fly = { from: s.x, to: s.x + d, t0: s.t, t1: s.t + dur, charge };
    s.phase = 'fly'; s.hops++; s.bestHop = Math.max(s.bestHop, d);
    s.events.push({ type: 'hop', d, charge });
  }

  function land(s) {
    const P = s.P, x = s.fly.to;
    // 파문 안인가?
    let inside = false, nearOver = Infinity;
    for (const r of liveRipples(s, s.t)) {
      const over = Math.abs(x - r.x) - rippleR(P, s.t - r.t0);
      if (over <= 0) inside = true; else nearOver = Math.min(nearOver, over);
    }
    const had = s.chain;
    if (inside) { s.chain++; s.bestChain = Math.max(s.bestChain, s.chain); }
    else { s.chain = 0; if (had >= 2) s.breaks++; }
    // 연잎·갈대
    let kind = 'water', pts = P.hopPts;
    for (const th of s.things) {
      if (th.kind === 'lily' && !th.used && Math.abs(x - th.x) <= th.w) { kind = 'lily'; th.used = true; break; }
      if (th.kind === 'reed' && Math.abs(x - th.x) <= th.w / 2) { kind = 'reed'; break; }
    }
    if (kind === 'lily') { pts += P.lilyPts; s.power = Math.min(P.powerMax, s.power + P.lilyHeal); s.lilies++; }
    if (kind === 'reed') { pts = 0; s.power -= P.reedHit; s.reeds++; }
    const mult = multOf(P, s.chain);
    const gain = Math.round(pts * mult);
    s.score += gain;
    if (s.flag && !s.flag.done && Math.abs(x - s.flag.x) <= P.flagW) {
      const fp = s.flag.pts || P.flagPts; s.flag.done = true; s.flags++; s.score += fp; s.flagPts += fp;
      s.events.push({ type: 'flag', x, pts: fp });
    }
    s.x = x; s.fly = null; s.phase = 'ready';
    s.ripples.push({ x, t0: s.t });
    if (s.ripples.length > 12) s.ripples = s.ripples.slice(-12);
    s.events.push({ type: 'land', x, kind, inside, chain: s.chain, had, mult, gain, near: !inside && nearOver < P.nearGap, nearOver });
    ensureWorld(s);
    if (s.power <= 0) { s.phase = 'over'; s.why = 'sink'; s.events.push({ type: 'end' }); return; }
    if (s.queued != null) { const c = s.queued; s.queued = null; startHop(s, c); }
  }

  function step(s, dt) {
    if (s.phase === 'over') return;
    const P = s.P;
    s.t += dt;
    if (s.holding) s.charge = Math.min(P.chargeMax, s.charge + dt);
    s.power -= P.drain * dt;
    // 잉어: 예고 후 지나가며 그 구간의 파문을 지움
    if (!s.carp && s.t >= s.nextCarp - P.carpWarn) {
      s.carp = { state: 'warn', x: s.x + P.carpAhead[0] + s.rand2() * (P.carpAhead[1] - P.carpAhead[0]), at: s.nextCarp };
      s.events.push({ type: 'carpWarn' });
    }
    if (s.carp && s.t >= s.carp.at) {
      const c = s.carp, before = s.ripples.length;
      s.ripples = s.ripples.filter((r) => Math.abs(r.x - c.x) > P.carpW);
      s.events.push({ type: 'carp', x: c.x, erased: before - s.ripples.length });
      s.carp = null; s.nextCarp = s.t + P.carpEvery;
    }
    // 구간 깃발: 20초마다 앞쪽에 새로 세움 (처음 내려앉으면 보너스)
    if (s.flag && s.t >= s.flag.until) { s.events.push({ type: 'flagEnd', missed: !s.flag.done }); s.flag = null; }
    if (!s.flag && s.t >= s.nextFlag && s.t < P.duration - 4) {
      const ahead = P.flagAhead[0] + s.flagRng() * (P.flagAhead[1] - P.flagAhead[0]);
      s.flag = { x: (s.fly ? s.fly.to : s.x) + ahead, until: s.t + P.flagEvery, done: false, pts: s.t >= P.duration - P.finalSec ? P.flagFinalPts : P.flagPts };
      s.nextFlag = s.t + P.flagEvery; s.events.push({ type: 'flagNew', x: s.flag.x, pts: s.flag.pts });
    }
    if (s.fly && s.t >= s.fly.t1) land(s);
    if (s.phase === 'over') return;
    if (s.power <= 0) { s.phase = 'over'; s.why = 'sink'; s.events.push({ type: 'end' }); return; }
    if (s.t >= P.duration) { s.phase = 'over'; s.why = 'time'; s.events.push({ type: 'end' }); }
  }

  return { makeRng, paramsFrom, newRun, press, release, step, preview, previewInside, previewNear, liveRipples, rippleR, multOf, windNow, hopDist, hopsLeft, flagLeft, stonePos, carpWarnLeft, lilyHint, finalLeft };
});
