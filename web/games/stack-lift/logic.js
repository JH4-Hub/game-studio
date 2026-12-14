// 쌓기 승강기 — 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같이 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StackLiftLogic = factory();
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

  // 승강기 위치(1~floors, 소수): 삼각파로 끝없이 오르내림
  function posAt(P, t) {
    const span = P.floors - 1, period = span * 2;
    const x = ((t * P.speed) + 0) % period; // 1층에서 출발
    return 1 + (x <= span ? x : period - x);
  }
  function dirAt(P, t) { const span = P.floors - 1, x = (t * P.speed) % (span * 2); return x < span ? 1 : -1; }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), t: 0, hearts: P.hearts, score: 0, delivered: 0, bestChain: 0,
      mt: 0, holdLeft: 0, holdUsed: false, cars: [], queues: Array.from({ length: P.floors }, () => []), nextSpawn: P.grace != null ? P.grace : 10, cool: 0, nextId: 1,
      phase: 'play', events: [], lost: 0, lostBy: Array(P.floors).fill(0), taps: 0, wasted: 0, outageUntil: -1, outageDone: false };
    s.next = drawNext(s);
    return s;
  }
  // 다음에 등장할 손님의 출발·도착 층을 미리 뽑아 둠 (화면 미리 보기용)
  function drawNext(s) {
    const P = s.P, from = Math.floor(s.rand() * P.floors);
    let to = Math.floor(s.rand() * (P.floors - 1)); if (to >= from) to++;
    return { from: from + 1, to: to + 1 };
  }

  // 정전까지 남은 초 (예고 구간 밖이면 0)
  function warnLeft(s) { const l = s.P.blackoutAt - s.t; return !s.outageDone && l > 0 && l <= s.P.warnLen ? l : 0; }
  function capacity(s) { return s.t < s.outageUntil ? s.P.blackoutCap : s.P.capacity; }
  function isVipTime(s) { return s.t >= s.P.vipAt; }
  // 러시 타임: rushAt 부터 rushLen 초 동안 손님이 rushMul 배로 몰림 (rushWarn 초 전부터 예고)
  function rushLeft(s) { const l = s.P.rushAt + s.P.rushLen - s.t; return s.t >= s.P.rushAt && l > 0 ? l : 0; }
  function rushWarnLeft(s) { const l = s.P.rushAt - s.t; return l > 0 && l <= s.P.rushWarn ? l : 0; }
  function spawnGap(s) { // 시간이 갈수록 촘촘해짐
    const k = Math.min(1, s.t / s.P.duration);
    const g = s.P.spawnStart + (s.P.spawnEnd - s.P.spawnStart) * k;
    return rushLeft(s) > 0 ? g / s.P.rushMul : g;
  }

  function spawn(s) {
    const P = s.P, nx = s.next, from = nx.from - 1, to = nx.to - 1;
    s.next = drawNext(s);
    const vip = isVipTime(s) && s.rand() < P.vipChance;
    const q = s.queues[from];
    if (q.length >= P.queueMax) return; // 줄이 꽉 차면 못 섬
    const pat = vip ? P.patience * P.vipPatience : P.patience;
    q.push({ id: s.nextId++, to: to + 1, vip, pat, maxPat: pat });
  }

  // dt 초만큼 시간을 진행 (작은 조각으로 쪼개 불러도 됨)
  function step(s, dt) {
    if (s.phase !== 'play') return;
    const P = s.P;
    s.t += dt; if (s.holdLeft > 0) { s.holdLeft = Math.max(0, s.holdLeft - dt); if (s.holdLeft === 0) s.events.push({ type: 'holdEnd' }); } else s.mt += dt;
    s.cool = Math.max(0, s.cool - dt);
    if (!s.outageDone && !s.warned && s.t >= P.blackoutAt - P.warnLen) { s.warned = true; s.events.push({ type: 'warn' }); }
    if (!s.outageDone && s.t >= P.blackoutAt) { s.outageDone = true; s.outageUntil = s.t + P.blackoutLen; s.events.push({ type: 'outage' }); }
    if (s.outageUntil > 0 && s.t >= s.outageUntil && !s.outageEnded) { s.outageEnded = true; s.events.push({ type: 'power' }); }
    if (!s.rushWarned && s.t >= P.rushAt - P.rushWarn) { s.rushWarned = true; s.events.push({ type: 'rushWarn' }); }
    if (!s.rushOn && s.t >= P.rushAt) { s.rushOn = true; s.events.push({ type: 'rush' }); }
    if (s.rushOn && !s.rushEnded && s.t >= P.rushAt + P.rushLen) { s.rushEnded = true; s.events.push({ type: 'rushEnd' }); }
    if (s.t >= s.P.vipAt && !s.vipAnnounced) { s.vipAnnounced = true; s.events.push({ type: 'vip' }); }
    while (s.t >= s.nextSpawn) { spawn(s); s.nextSpawn += spawnGap(s); }
    s.queues.forEach((q, f) => {
      for (let i = q.length - 1; i >= 0; i--) {
        q[i].pat -= dt;
        if (q[i].pat <= 0) { s.events.push({ type: 'leave', floor: f + 1, vip: q[i].vip }); q.splice(i, 1); s.hearts--; s.lost++; s.lostBy[f]++; }
      }
    });
    if (s.hearts <= 0) { s.hearts = 0; s.phase = 'lost'; return; }
    if (s.t >= P.duration) s.phase = 'won';
  }

  // 탭: 지금 가장 가까운 층에서 문 열기. 층 사이이면 열리지 않음
  function tap(s) {
    if (s.phase !== 'play') return { ok: false };
    const P = s.P;
    s.taps++;
    if (s.cool > 0) return { ok: false, why: 'cool' };
    const pos = posAt(P, s.mt), floor = Math.round(pos);
    if (Math.abs(pos - floor) > P.tolerance) {
      s.wasted++;
      // 가까운 층 기준: 그 층을 향해 오는 중이면 '일찍', 이미 지나쳤으면 '늦음'
      const approaching = (floor - pos) * dirAt(P, s.mt) > 0;
      return { ok: false, why: 'between', floor, early: approaching, arrow: floor > pos ? 'up' : 'down' };
    }
    s.cool = P.cooldown;
    const r = { ok: true, floor, out: [], boarded: null, points: 0 };
    // 맨 위 손님부터, 목적지가 같으면 연달아 내림
    let chain = 0;
    while (s.cars.length && s.cars[s.cars.length - 1].to === floor) {
      const p = s.cars.pop(); chain++;
      const pts = (p.vip ? P.vipPoints : P.points) + (chain - 1) * P.chainBonus;
      s.score += pts; r.points += pts; s.delivered++; r.out.push(p);
    }
    if (chain > s.bestChain) s.bestChain = chain;
    r.chain = chain;
    const q = s.queues[floor - 1];
    if (q.length && s.cars.length < capacity(s)) { r.boarded = q.shift(); s.cars.push(r.boarded); }
    else if (q.length) r.full = true;
    if (!r.out.length && !r.boarded) s.wasted++;
    else if (Math.abs(pos - floor) <= P.centerTol) { r.perfect = true; r.points += P.perfectPoints; s.score += P.perfectPoints; s.perfects = (s.perfects || 0) + 1; }
    return r;
  }

  // 잠깐 멈춤: 판당 한 번, P.holdLen 초 동안 승강기가 지금 자리에 멈춤 (손님 참을성은 계속 닳음)
  function hold(s) {
    if (s.phase !== 'play' || s.holdUsed || s.holdLeft > 0) return false;
    s.holdUsed = true; s.holdLeft = s.P.holdLen; return true;
  }
  function posNow(s) { return posAt(s.P, s.mt); }
  function dirNow(s) { return dirAt(s.P, s.mt); }

  // 지금 문을 열면 어떻게 되는지 (화면 미리보기용)
  function peek(s, floor) {
    const top = s.cars[s.cars.length - 1];
    return { exits: !!top && top.to === floor, canBoard: s.queues[floor - 1].length > 0 && s.cars.length - (top && top.to === floor ? 1 : 0) < capacity(s) };
  }

  // 가장 많이 떠나보낸 층: { floor, n } (없으면 null, 동률이면 낮은 층)
  function worstFloor(s) {
    let bf = 0, bn = 0;
    s.lostBy.forEach((n, i) => { if (n > bn) { bn = n; bf = i + 1; } });
    return bn ? { floor: bf, n: bn } : null;
  }

  return { nextCustomer: (s) => s.next, worstFloor, hold, posNow, dirNow, makeRng, paramsFrom, posAt, dirAt, newRun, step, tap, peek, capacity, warnLeft, spawnGap, rushLeft, rushWarnLeft };
});
