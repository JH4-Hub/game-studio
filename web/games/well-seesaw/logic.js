// 우물 두레박 시소 — 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같이 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WellSeesawLogic = factory();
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

  // 높이 h: 0=우물 바닥, 1=맨 위. 기울기 x: -1(왼쪽이 올라감) ~ +1(오른쪽이 올라감)
  // 왼쪽 두레박 높이 = 0.5 - x/2, 오른쪽 = 0.5 + x/2
  function heightOf(s, lane) { return lane === 0 ? 0.5 - s.x / 2 : 0.5 + s.x / 2; }
  function targetX(s) { // 무거운 쪽이 내려감 → 반대쪽이 올라감 (x>0 이면 왼쪽 낮음)
    const d = (s.load[0] - s.load[1]) * s.P.tilt; // 왼쪽이 무거우면 +
    return Math.max(-1, Math.min(1, d));
  }

  function newRun(P, seed) {
    return { P, seed, rand: makeRng(seed), t: 0, x: 0, v: 0, load: [0, 0], stoneN: [0, 0], cool: [0, 0], items: [], nextId: 1,
      nextSpawn: P.grace, score: 0, coins: 0, combo: 0, bestCombo: 0, spills: 0, bottomT: 0, missed: 0, missedCoins: 0,
      stoneRainAt: P.rainAt, rainDone: false, rainLeft: 0, rainSpawned: 0, pairAt: P.pairAt == null ? 80 : P.pairAt, pairWavesLeft: -1, pairNext: 0, pairDone: false, phase: 'play', events: [], why: '' };
  }

  // 금화 선: 1분 이후 조금씩 올라감
  function goldAt(s) {
    const P = s.P, a = P.goldRiseAt == null ? 60 : P.goldRiseAt, r = P.goldRise || 0;
    const k = Math.max(0, Math.min(1, (s.t - a) / Math.max(1, P.duration - a)));
    return P.goldH + r * k;
  }
  function rainWarnLeft(s) { const l = s.stoneRainAt - s.t; return !s.rainDone && l > 0 && l <= s.P.rainWarn ? l : 0; }
  function pairWarnLeft(s) { const l = s.pairAt - s.t; return !s.pairDone && s.pairWavesLeft < 0 && l > 0 && l <= (s.P.pairWarn || 3) ? l : 0; }
  function rainActive(s) { return s.rainLeft > 0; }

  function pickKind(s) {
    const k = Math.min(1, s.t / s.P.duration);
    const r = s.rand();
    const coinP = s.P.coinChance;
    if (r < coinP) return 'coin';
    const stoneP = s.P.stoneStart + (s.P.stoneEnd - s.P.stoneStart) * k;
    return s.rand() < stoneP ? 'stone' : 'water';
  }
  function spawn(s, kind, lane) {
    s.items.push({ id: s.nextId++, kind, lane: lane == null ? (s.rand() < 0.5 ? 0 : 1) : lane, p: 0 });
  }
  function spawnGap(s) {
    const k = Math.min(1, s.t / s.P.duration);
    return s.P.spawnStart + (s.P.spawnEnd - s.P.spawnStart) * k;
  }

  // 첫 판 시범: 돌 한 개를 왼쪽에 떨어뜨림 (난수는 쓰지 않음)
  function demoStone(s) { s.items.push({ id: s.nextId++, kind: 'stone', lane: 0, p: 0 }); }

  // 두레박 비우기 (탭). 재충전 중이면 실패
  function tap(s, lane) {
    if (s.phase !== 'play') return { ok: false, why: 'over' };
    if (s.cool[lane] > 0) return { ok: false, why: 'cool', left: s.cool[lane] };
    const was = s.load[lane];
    s.load[lane] = 0; s.stoneN[lane] = 0; s.cool[lane] = s.P.cooldown;
    s.events.push({ type: 'pour', lane, was });
    return { ok: true, was };
  }

  function fall(s, it) { // 물건이 두레박 높이에 닿았나
    const hb = heightOf(s, it.lane);
    // 화면 위(p=0)가 높이 1 + 여유, 아래(p=1)가 높이 0 : 물건 높이 = 1.1 - 1.1 * p
    const hi = s.P.topH * (1 - it.p);
    return hi <= hb;
  }

  function step(s, dt) {
    if (s.phase !== 'play') return;
    const P = s.P;
    s.t += dt;
    s.events.length = 0;
    // 시소 스프링 (출렁임)
    const tx = targetX(s);
    s.v += (tx - s.x) * P.spring * dt;
    s.v *= Math.exp(-P.damp * dt);
    s.x += s.v * dt;
    if (s.x > 1) { s.x = 1; s.v = Math.min(0, s.v); } else if (s.x < -1) { s.x = -1; s.v = Math.max(0, s.v); }
    for (let i = 0; i < 2; i++) s.cool[i] = Math.max(0, s.cool[i] - dt);

    // 등장
    s.nextSpawn -= dt;
    if (s.nextSpawn <= 0) { spawn(s, pickKind(s)); s.nextSpawn += spawnGap(s); }
    // 돌비
    if (!s.rainDone && s.t >= s.stoneRainAt) { s.rainDone = true; s.rainLeft = P.rainLen; s.rainSpawned = 0; s.events.push({ type: 'rain' }); }
    if (s.rainLeft > 0) {
      s.rainLeft -= dt;
      const want = Math.floor((1 - Math.max(0, s.rainLeft) / P.rainLen) * P.rainCount);
      while (s.rainSpawned < want) { spawn(s, 'stone', s.rainSpawned % 2); s.rainSpawned++; }
      if (s.rainLeft <= 0) s.events.push({ type: 'rainEnd' });
    }

    // 짝 낙하: 양쪽에 동시에 (한쪽 돌, 반대쪽 물방울) 몇 번 연달아
    if (!s.pairDone && s.pairWavesLeft < 0 && s.t >= s.pairAt) { s.pairWavesLeft = P.pairWaves || 4; s.pairNext = 0; s.pairIdx = 0; s.events.push({ type: 'pair' }); }
    if (s.pairWavesLeft > 0) {
      s.pairNext -= dt;
      if (s.pairNext <= 0) {
        const a = s.pairIdx % 2; spawn(s, 'stone', a); spawn(s, 'water', 1 - a); s.pairIdx++;
        s.pairWavesLeft--; s.pairNext += P.pairGap || 1.1;
        if (s.pairWavesLeft <= 0) { s.pairDone = true; s.events.push({ type: 'pairEnd' }); }
      }
    }

    // 낙하 + 닿음
    const keep = [];
    for (const it of s.items) {
      it.p += dt / P.fallTime;
      if (fall(s, it)) { keep.push(it); continue; }
      const h = heightOf(s, it.lane);
      if (it.kind === 'coin') {
        if (h >= goldAt(s)) {
          s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo); s.coins++;
          const pts = P.coinPoints + P.comboPoints * Math.min(s.combo - 1, P.comboCap);
          s.score += pts; s.events.push({ type: 'coin', lane: it.lane, pts, combo: s.combo });
        } else {
          s.combo = 0; s.missedCoins++; s.events.push({ type: 'coinMiss', lane: it.lane, h });
        }
      } else {
        const w = it.kind === 'stone' ? P.stoneW : P.waterW;
        if (s.load[it.lane] + w > P.cap) {
          s.spills++; s.events.push({ type: 'spill', lane: it.lane, kind: it.kind });
          if (s.spills >= P.maxSpills) { s.phase = 'lost'; s.why = 'spill'; s.events.push({ type: 'end' }); }
        } else {
          s.load[it.lane] += w; if (it.kind === 'stone') s.stoneN[it.lane]++; s.events.push({ type: 'catch', lane: it.lane, kind: it.kind });
        }
      }
    }
    s.items = keep;

    // 바닥에 닿음: 한쪽이 바닥 근처에 계속 있으면 끝
    if (Math.abs(s.x) >= P.bottomX) s.bottomT += dt; else s.bottomT = Math.max(0, s.bottomT - dt * 2);
    if (s.bottomT >= P.bottomGrace && s.phase === 'play') { s.phase = 'lost'; s.why = 'bottom'; s.events.push({ type: 'end' }); }
    if (s.phase === 'play' && s.t >= P.duration) { s.phase = 'won'; s.events.push({ type: 'end' }); }
  }

  return { makeRng, paramsFrom, newRun, step, tap, heightOf, targetX, rainWarnLeft, pairWarnLeft, rainActive, goldAt, spawnGap, demoStone };
});
