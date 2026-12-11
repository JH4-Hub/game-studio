// 풍선 복어 — 게임 규칙 (화면과 분리: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
// 세계: 가로 W × 세로 H. 복어는 x 고정, 높이 y = 크기 s. 누르면 작아지며 가라앉고, 떼면 부풀며 떠오른다.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PufferLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const W = 16, H = 10, PX = 3;
  // 먹이 종류: r 반지름, lo~hi 나타나는 높이, gain 먹으면 커지는 양, pts 점수
  const KINDS = [
    { id: 'minnow', name: '멸치', r: 0.34, lo: 0.9, hi: 2.2, gain: 0.35, pts: 1 },
    { id: 'shrimp', name: '새우', r: 0.62, lo: 2.4, hi: 4.4, gain: 0.6, pts: 3 },
    { id: 'jelly', name: '해파리', r: 0.95, lo: 4.4, hi: 6.2, gain: 0.9, pts: 7 },
    { id: 'abalone', name: '전복', r: 1.12, lo: 6.6, hi: 7.2, gain: 1.4, pts: 20, bonus: true },
  ];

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

  const tideMul = (s) => s.tide > 0 ? s.P.tideStrong : s.tide < 0 ? s.P.tideWeak : 1;
  const radius = (s) => 0.35 + 0.12 * s; // 크기 → 몸 반지름

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), t: 0, size: P.startSize, grown: 0, hearts: P.hearts,
      score: 0, eaten: 0, bestSize: P.startSize, foods: [], spawnIn: 0.6, bonusIn: P.bonusFirst, inv: 0,
      held: false, phase: 'play', cause: '', events: [], nextId: 1, heldTime: 0, hurt: 0, eatenBy: {}, nearCount: 0, combo: 0, comboT: 0, bestCombo: 0, comboBonus: 0, warned: false, heartBonus: 0, grazes: 0, grazeBonus: 0,
      schoolIn: P.schoolFirst, schools: 0, schoolsDone: 0, schoolBonus: 0, nextSchool: 1,
      tide: 0, tideDir: (Math.imul(seed >>> 0, 2654435761) >>> 20) & 1 ? 1 : -1, tideState: 0 };
    return s;
  }

  function spawn(s, kind) {
    const k = KINDS[kind];
    const y = k.lo + s.rand() * (k.hi - k.lo);
    const sp = s.P.foodSpeed * (0.85 + s.rand() * 0.3);
    s.foods.push({ id: s.nextId++, kind, x: W + k.r + 0.5, y, r: k.r, vx: -sp });
  }

  function pickKind(s) {
    // 시간이 지날수록 큰 먹이가 늘어난다
    const f = Math.min(1, s.t / s.P.duration);
    const w = [3 - 1.5 * f, 2.6, 1.2 + 1.2 * f];
    let x = s.rand() * (w[0] + w[1] + w[2]);
    for (let i = 0; i < 3; i++) { if (x < w[i]) return i; x -= w[i]; }
    return 2;
  }

  // dt 초만큼 진행. held: 화면을 누르고 있는가
  function step(s, dt, held) {
    if (s.phase !== 'play') return;
    const P = s.P;
    s.events = [];
    s.held = !!held;
    s.t += dt;
    if (s.inv > 0) s.inv = Math.max(0, s.inv - dt);
    if (s.comboT > 0) { s.comboT -= dt; if (s.comboT <= 0) { s.comboT = 0; s.combo = 0; } }

    // 크기(=높이): 누르면 작아지고, 떼면 부푼다. 많이 먹을수록 더 빨리 떠오른다
    if (held) {
      s.size = Math.max(P.minSize, s.size - P.deflate * dt);
      s.grown = Math.max(0, s.grown - P.grownLoss * dt);
      s.heldTime += dt;
    } else {
      s.size += (P.inflate + P.floatPerGrown * s.grown) * tideMul(s) * dt;
    }

    // 조류: tideAt 초에 tideLen 초 동안 떠오르는 힘이 약해지거나(-1) 세진다(+1). 2초 전 예고
    const ts = s.t >= P.tideAt && s.t < P.tideAt + P.tideLen ? 2 : s.t >= P.tideAt - P.tideWarn && s.t < P.tideAt ? 1 : 0;
    if (ts !== s.tideState) { s.tideState = ts; s.events.push({ type: ts === 2 ? 'tide' : ts === 1 ? 'tideWarn' : 'tideEnd', dir: s.tideDir }); }
    s.tide = ts === 2 ? s.tideDir : 0;

    // 먹이 만들기
    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      spawn(s, pickKind(s));
      s.spawnIn = P.spawnGap * (1 - 0.35 * Math.min(1, s.t / P.duration)) * (0.7 + s.rand() * 0.6);
    }
    s.schoolIn -= dt; // 먹이 떼 줄: 멸치 N마리가 같은 높이로 일직선
    if (s.schoolIn <= 0) {
      const y = 1.0 + s.rand() * 5.5, sp = P.foodSpeed, id = s.nextSchool++; s.schools++;
      for (let i = 0; i < P.schoolN; i++) s.foods.push({ id: s.nextId++, kind: 0, x: W + 0.84 + i * P.schoolGapX, y, r: KINDS[0].r, vx: -sp, school: id });
      s.schoolIn = P.schoolEvery; s.events.push({ type: 'school', y });
    }
    s.bonusIn -= dt;
    if (!s.warned && s.bonusIn <= P.bonusWarn && s.bonusIn > 0) { s.warned = true; s.events.push({ type: 'bonusWarn' }); }
    if (s.bonusIn <= 0) { spawn(s, 3); s.bonusIn = P.bonusGap; s.warned = false; s.events.push({ type: 'bonus' }); }

    const pr = radius(s.size);
    for (const f of s.foods) f.x += f.vx * dt;
    // 부딪힘
    for (const f of s.foods) {
      if (f.dead) continue;
      const dx = f.x - PX, dy = f.y - s.size;
      if (dx * dx + dy * dy <= (pr + f.r) * (pr + f.r)) {
        const k = KINDS[f.kind];
        if (f.r < pr) { // 먹기
          f.dead = true;
          const near = room(s) < P.nearRoom; // 가시 한 칸 안쪽에서 먹으면 점수 2배
          s.combo = s.comboT > 0 ? Math.min(P.comboMax, s.combo + 1) : 1; s.comboT = P.comboWindow;
          if (s.combo > s.bestCombo) s.bestCombo = s.combo;
          const cb = s.combo >= 2 ? s.combo : 0; s.comboBonus += cb;
          const pts = (near ? k.pts * 2 : k.pts) + cb;
          s.score += pts; s.eaten++; if (near) s.nearCount = (s.nearCount || 0) + 1;
          s.eatenBy[k.id] = (s.eatenBy[k.id] || 0) + 1;
          s.size += k.gain * P.eatPuff;
          s.grown += k.gain;
          if (f.school) { const g = s.foods.filter((o) => o.school === f.school && !o.dead); // 이 줄에 남은 멸치(방금 먹은 것 제외)
            if (!g.length && !f.schoolLost && !s.foods.some((o) => o.school === f.school && o.lost)) { s.schoolsDone++; s.schoolBonus += P.schoolPts; s.score += P.schoolPts; s.events.push({ type: 'sweep', pts: P.schoolPts, x: f.x, y: f.y }); } }
          s.events.push({ type: 'eat', kind: f.kind, x: f.x, y: f.y, pts, near, combo: s.combo, bonus: !!k.bonus });
        } else if (s.inv <= 0) { // 나보다 큰 먹이에 닿음
          s.hearts--; s.hurt++; s.combo = 0; s.comboT = 0; s.inv = P.invTime; f.dead = true;
          s.events.push({ type: 'hit', kind: f.kind, x: f.x, y: f.y });
          if (s.hearts <= 0) { s.phase = 'over'; s.cause = 'hearts'; }
        }
      }
    }
    for (const f of s.foods) { // 큰 먹이 스치기: 하트에 닿지 않고 간발의 차로 지나가면 +grazePts
      if (f.dead || f.r < pr - 1e-9 && !f.big) continue;
      if (f.r >= pr) { f.big = true; const dx = f.x - PX, dy = f.y - s.size, gap = Math.sqrt(dx * dx + dy * dy) - (pr + f.r); if (f.gap === undefined || gap < f.gap) f.gap = gap; }
      if (f.big && !f.grazed && f.x < PX - pr - f.r && f.gap < P.grazeGap) {
        f.grazed = true; s.grazes++; s.grazeBonus += P.grazePts; s.score += P.grazePts;
        s.events.push({ type: 'graze', pts: P.grazePts, x: PX, y: f.y });
      }
    }
    for (const f of s.foods) if (f.school && !f.dead && f.x <= -2) for (const o of s.foods) if (o.school === f.school) o.lost = true; // 놓친 줄은 싹쓸이 불가
    s.foods = s.foods.filter((f) => !f.dead && f.x > -2);
    if (s.size > s.bestSize) s.bestSize = s.size;

    // 천장 가시
    if (s.phase === 'play' && s.size + radius(s.size) >= H - P.spikeH) {
      s.phase = 'over'; s.cause = 'spike'; s.events.push({ type: 'pop' });
    }
    // 시간 끝: 살아서 버티면 완주
    if (s.phase === 'play' && s.t >= P.duration) {
      s.phase = 'won'; s.cause = 'time';
      s.heartBonus = s.hearts * (P.heartBonus || 0); s.score += s.heartBonus; // 완주 보너스: 남은 하트 1개당 점수
    }
  }

  // 지금 가시까지 남은 높이 (0이면 터짐)
  function room(s) { return H - s.P.spikeH - (s.size + radius(s.size)); }

  return { W, H, PX, KINDS, makeRng, paramsFrom, radius, newRun, step, room };
});
