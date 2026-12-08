// 심해 낚싯줄 — 게임 규칙 (화면과 분리: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
// 좌표: 깊이 y 0(수면)~1(바닥), 가로 x 0~1. 낚싯바늘은 x=0.5 에 고정, 위아래로만 움직인다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DeepLineLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 물고기 3종: 깊이 구간(y0~y1), 기본 값, 크기
  const KINDS = [
    { id: 'anchovy', name: '멸치', y0: 0.08, y1: 0.33, value: 4, r: 0.035, speed: 0.16 },
    { id: 'bream', name: '도미', y0: 0.38, y1: 0.66, value: 14, r: 0.04, speed: 0.12 },
    { id: 'lantern', name: '등불어', y0: 0.72, y1: 0.96, value: 40, r: 0.045, speed: 0.09 },
  ];
  const HOOK_X = 0.5;
  const HOOK_R = 0.03;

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

  function makeFish(s, kind, k) {
    const dir = s.rand() < 0.5 ? -1 : 1;
    return { kind, x: s.rand(), y: kind === undefined ? 0 : KINDS[kind].y0 + (KINDS[kind].y1 - KINDS[kind].y0) * ((k + s.rand() * 0.6) / Math.max(1, s.counts[kind])),
      vx: dir * KINDS[kind].speed * (0.7 + s.rand() * 0.6) };
  }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), time: P.oxygen, elapsed: 0, phase: 'idle', depth: 0, cool: 0,
      haul: [], score: 0, casts: 0, cuts: 0, lostTotal: 0, bankedByKind: [0, 0, 0], maxDepth: 0, bestHaul: 0,
      fish: [], jelly: [], events: [], over: false };
    const total = P.fishCount;
    s.counts = [Math.round(total * 0.4), Math.round(total * 0.35), Math.max(1, total - Math.round(total * 0.4) - Math.round(total * 0.35))];
    for (let k = 0; k < 3; k++) for (let i = 0; i < s.counts[k]; i++) s.fish.push(makeFish(s, k, i));
    for (let i = 0; i < P.jellyCount; i++) {
      const by = 0.3 + 0.68 * ((i + 0.3 + s.rand() * 0.5) / P.jellyCount);
      s.jelly.push({ x: s.rand(), by, y: by, vx: (s.rand() < 0.5 ? -1 : 1) * P.jellySpeed * (0.7 + s.rand() * 0.6), ph: s.rand() * 6.28 });
    }
    return s;
  }

  // hold: 지금 누르고 있나. dt: 초. 이벤트는 s.events 에 쌓인다 (화면이 꺼내 씀)
  function step(s, dt, hold) {
    if (s.over) return;
    const P = s.P;
    s.elapsed += dt;
    if (s.time > 0) s.time = Math.max(0, s.time - dt);
    if (s.cool > 0) s.cool = Math.max(0, s.cool - dt);

    for (const f of s.fish) { f.x += f.vx * dt; if (f.x < -0.05) f.x += 1.1; if (f.x > 1.05) f.x -= 1.1; }
    for (const j of s.jelly) {
      j.x += j.vx * dt; if (j.x < -0.08) j.x += 1.16; if (j.x > 1.08) j.x -= 1.16;
      j.y = j.by + 0.025 * Math.sin(s.elapsed * 1.6 + j.ph);
    }

    if (s.phase === 'idle') {
      if (s.time <= 0) { s.over = true; s.events.push({ t: 'over' }); return; }
      if (hold && s.cool <= 0) { s.phase = 'down'; s.casts++; s.events.push({ t: 'cast' }); }
      return;
    }
    if (s.phase === 'down') {
      if (!hold || s.depth >= 1 || s.time <= 0) s.phase = 'up';
      else { s.depth = Math.min(1, s.depth + P.downSpeed * dt); if (s.depth > s.maxDepth) s.maxDepth = s.depth; }
    }
    if (s.phase === 'up') {
      s.depth = Math.max(0, s.depth - P.upSpeed * dt);
      if (s.haul.length < P.lineCap) {
        for (let i = 0; i < s.fish.length; i++) {
          const f = s.fish[i], k = KINDS[f.kind];
          if (Math.abs(f.x - HOOK_X) < HOOK_R + k.r && Math.abs(f.y - s.depth) < HOOK_R + k.r) {
            s.haul.push(f.kind);
            s.events.push({ t: 'catch', kind: f.kind, y: f.y });
            s.fish[i] = respawn(s, f.kind);
            if (s.haul.length >= P.lineCap) break;
          }
        }
      }
    }
    // 해파리: 내려갈 때도 올라올 때도 닿으면 줄이 끊김
    for (const j of s.jelly) {
      if (Math.abs(j.x - HOOK_X) < HOOK_R + P.jellySize && Math.abs(j.y - s.depth) < HOOK_R + P.jellySize && s.depth > 0.02) {
        const lost = haulValue(s, s.haul);
        s.cuts++; s.lostTotal += lost; s.events.push({ t: 'cut', lost, y: s.depth, haul: s.haul.length });
        s.haul = []; s.depth = 0; s.phase = 'idle'; s.cool = P.cutCooldown;
        return;
      }
    }
    if (s.phase === 'up' && s.depth <= 0) {
      const v = haulValue(s, s.haul);
      s.score += v; s.casts && (s.bestHaul = Math.max(s.bestHaul, v));
      s.haul.forEach((k) => { s.bankedByKind[k] += KINDS[k].value * s.P.valueMult; });
      s.events.push({ t: 'bank', value: v, n: s.haul.length });
      s.haul = []; s.phase = 'idle';
    }
  }

  // 다시 나타날 땐 반대편 가장자리에서
  function respawn(s, kind) {
    const f = makeFish(s, kind, Math.floor(s.rand() * s.counts[kind]));
    f.x = f.vx > 0 ? -0.04 : 1.04;
    return f;
  }

  // 줄에 매달린 개수가 많을수록 보너스 (한 번에 많이 건질수록 이득)
  function haulValue(s, haul) {
    let v = 0;
    for (const k of haul) v += KINDS[k].value * s.P.valueMult;
    return Math.round(v * (1 + s.P.comboBonus * Math.max(0, haul.length - 1)));
  }

  function drain(s) { const e = s.events; s.events = []; return e; }

  return { KINDS, HOOK_X, HOOK_R, makeRng, paramsFrom, newRun, step, haulValue, drain };
});
