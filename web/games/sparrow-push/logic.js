// 참새 밀치기 — 게임 규칙 (화면 없음: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
// 판 = 전깃줄 wires 줄 × 줄당 lineLen 칸. 칸은 한 줄로 이어 번호(0..)를 매김: 줄 끝 다음은 다음 줄 처음.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SparrowPushLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.getState = () => a; f.setState = (v) => { a = v; };
    return f;
  }

  // 무르기용: 판 상태를 통째로 복사해 두고 되돌린다 (난수 위치도 함께 → 되돌린 뒤 같은 밀기를 하면 같은 결과)
  function snapshot(s) {
    return { slots: s.slots.map((b) => b && { id: b.id, c: b.c }), nextId: s.nextId, moves: s.moves, pushes: s.pushes, score: s.score,
      cleared: s.cleared, windIn: s.windIn, windWire: s.windWire, windWire2: s.windWire2, lastColor: s.lastColor, phase2: s.phase2, sawFresh: s.sawFresh, missionNo: s.missionNo, missionsDone: s.missionsDone,
      mission: s.mission && Object.assign({}, s.mission), offer: s.offer && s.offer.slice(), rng: s.rand.getState() };
  }
  function restore(s, snap) {
    s.slots = snap.slots.map((b) => b && { id: b.id, c: b.c });
    ['nextId', 'moves', 'pushes', 'score', 'cleared', 'windIn', 'windWire', 'windWire2', 'lastColor', 'phase2', 'sawFresh', 'missionNo', 'missionsDone'].forEach((k) => { s[k] = snap[k]; });
    s.mission = snap.mission && Object.assign({}, snap.mission); s.offer = snap.offer && snap.offer.slice();
    s.rand.setState(snap.rng);
  }

  // 친구 도전 코드: 판 씨앗(+보낸 사람의 최소 밀기 기록) ↔ 글자 한 줄. 예) SP-1k2m3n-14
  function encodeChallenge(seed, pushes) { return 'SP-' + (seed >>> 0).toString(36).toUpperCase() + (pushes > 0 ? '-' + pushes : ''); }
  function decodeChallenge(text) {
    const m = /^\s*SP-([0-9A-Za-z]{1,7})(?:-(\d{1,3}))?\s*$/.exec(String(text || ''));
    if (!m) return null;
    const seed = parseInt(m[1], 36);
    if (!(seed >= 0 && seed < 4294967296)) return null;
    return { seed, pushes: m[2] ? +m[2] : 0 };
  }

  function paramsFrom(balance) {
    const p = {};
    for (const [k, v] of Object.entries(balance.params)) p[k] = v.value;
    return Object.assign(p, balance.fixed || {});
  }

  function shuffle(rand, arr) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  const wireOf = (s, i) => Math.floor(i / s.P.lineLen);
  const wireSlots = (s, w) => s.slots.slice(w * s.P.lineLen, (w + 1) * s.P.lineLen);

  // 줄이 정리됐나: 참새가 flockMin 마리 이상이고 모두 같은 색
  function wireDone(s, w) {
    const birds = wireSlots(s, w).filter(Boolean);
    return birds.length >= s.P.flockMin && birds.every((b) => b.c === birds[0].c);
  }
  const doneWires = (s) => Array.from({ length: s.P.wires }, (_, w) => w).filter((w) => wireDone(s, w));

  function newBird(s, c) { return { id: s.nextId++, c }; }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), slots: [], nextId: 1, moves: P.startMoves, pushes: 0,
      score: 0, cleared: 0, windIn: P.windEvery, windWire: 0, windWire2: 1, lastColor: -1,
      phase2: false, sawFresh: false, missionNo: 0, missionsDone: 0, mission: null, offer: null };
    const n = P.wires * P.lineLen;
    // 정리된 판에서 시작해 scramble 번 거꾸로 섞는다 → 반드시 풀 수 있고, 어려움은 scramble 로 조절
    for (let tries = 0; tries < 200; tries++) {
      s.slots = Array(n).fill(null);
      for (let w = 0; w < P.wires; w++) for (let k = 0; k < P.flockMin; k++) s.slots[w * P.lineLen + k] = newBird(s, w);
      let steps = 0, guard = 0;
      while (steps < P.scramble && guard++ < 500) {
        const cand = []; s.slots.forEach((b, i) => { if (b && target(s, i, 1)) cand.push(i); });
        const i = cand[Math.floor(s.rand() * cand.length)];
        const t = target(s, i, s.rand() < 0.5 ? -1 : 1);
        for (let k = t.to; k !== i; k -= t.dir) s.slots[k] = s.slots[k - t.dir];
        s.slots[i] = null; steps++;
      }
      if (doneWires(s).length === 0) break;
    }
    pickWind(s);
    newMission(s);
    return s;
  }

  // 판 안 미션(4가지 순환): 'big' = 한 번 밀기로 4마리 이상 밀기, 'cross' = 밀려서 다음 줄로 넘어간 참새가 있게 밀기. 'wind' = 바람이 불기 전에 줄 하나 정리, 'double' = 한 번 밀기로 두 줄 동시 정리. 이루면 밀기 +missionBonus
  // 난수를 쓰지 않고 번갈아 낸다 (바람까지 4번 이상 남았을 때만 wind)
  // 새 미션은 바로 정해지지 않고 두 가지 후보(s.offer)가 나온다. 플레이어가 chooseMission 으로 고른다 (안 고르고 밀면 첫째가 자동 선택)
  function newMission(s) {
    const KINDS = ['wind', 'double', 'big', 'cross'], n = s.missionNo;
    let a = KINDS[n % 4], b = KINDS[(n + 1 + Math.floor(n / 4) % 3) % 4];
    const sub = (k, other) => (k === 'wind' && s.windIn < 4 ? ['double', 'big', 'cross'].find((x) => x !== other) : k);
    a = sub(a, b); b = sub(b, a);
    s.offer = [a, b]; s.mission = null; s.missionNo++;
  }
  function chooseMission(s, idx) {
    if (!s.offer) return null;
    const kind = s.offer[idx === 1 ? 1 : 0];
    s.mission = { kind, until: s.pushes + (kind === 'wind' ? s.windIn : s.P.missionDoublePushes), bonus: kind === 'double' ? s.P.missionBonus + 1 : s.P.missionBonus };
    s.offer = null;
    return s.mission;
  }

  // 다음 바람이 부는 줄 두 개를 미리 뽑아 둔다 (서로 다른 줄). 두 번째는 후반(windTwoAfter 번 밀기 뒤)에만 실제로 분다
  function pickWind(s, det) {
    const n = s.P.wires;
    s.windWire = det ? (s.windWire + 1) % n : Math.floor(s.rand() * n);
    s.windWire2 = det ? (s.windWire + 1) % n : (s.windWire + 1 + Math.floor(s.rand() * (n - 1))) % n;
  }
  // 이번 바람이 부는 줄들: 부는 시점의 밀기 번호가 windTwoAfter 를 넘으면 두 줄
  function windWires(s) {
    const at = s.pushes + Math.max(s.windIn, 1);
    return at > s.P.windTwoAfter && s.windWire2 !== s.windWire ? [s.windWire, s.windWire2] : [s.windWire];
  }

  // 탭한 칸 i 의 참새가 어느 빈 칸으로 밀리나. 양쪽이 같으면 pref(-1 왼쪽 / 1 오른쪽)
  function target(s, i, pref) {
    if (!s.slots[i]) return null;
    let l = -1, r = -1;
    for (let k = i - 1; k >= 0; k--) if (!s.slots[k]) { l = k; break; }
    for (let k = i + 1; k < s.slots.length; k++) if (!s.slots[k]) { r = k; break; }
    if (l < 0 && r < 0) return null;
    let dir;
    if (l < 0) dir = 1; else if (r < 0) dir = -1;
    else if (i - l < r - i) dir = -1; else if (r - i < i - l) dir = 1; else dir = pref === -1 ? -1 : 1;
    return { dir, to: dir === 1 ? r : l };
  }

  // 새 참새 보충: 이 줄들이 날아간 뒤 빈 곳에 새 색 참새 flockMin 마리가 앉는다
  function refill(s) {
    const used = new Set(s.slots.filter(Boolean).map((b) => b.c));
    const pool = [], total = s.P.colors + (s.phase2 ? 1 : 0), fresh = s.P.colors; // 세 줄째 정리 뒤엔 여섯 번째 색이 풀에 들어온다
    for (let c = 0; c < total; c++) if (!used.has(c) && c !== s.lastColor) pool.push(c);
    if (!pool.length) for (let c = 0; c < total; c++) if (!used.has(c)) pool.push(c);
    if (s.phase2 && !s.sawFresh && !used.has(fresh)) { pool.length = 0; pool.push(fresh); } // 처음 한 번은 새 색이 꼭 앉는다
    const c = pool.length ? pool[Math.floor(s.rand() * pool.length)] : Math.floor(s.rand() * total);
    s.lastColor = c; if (c === fresh) s.sawFresh = true;
    const empties = [];
    s.slots.forEach((b, i) => { if (!b) empties.push(i); });
    const placed = [];
    for (let k = 0; k < s.P.flockMin && empties.length; k++) {
      const j = Math.floor(s.rand() * empties.length);
      const i = empties.splice(j, 1)[0];
      s.slots[i] = newBird(s, c); placed.push(i);
    }
    return placed;
  }

  // 바람: 한 줄이 통째로 오른쪽으로 한 칸 돌아감
  function blow(s, w) {
    const L = s.P.lineLen, a = wireSlots(s, w);
    const rot = [a[L - 1], ...a.slice(0, L - 1)];
    rot.forEach((b, k) => { s.slots[w * L + k] = b; });
  }

  // 탭 처리. opts.noRefill: 봇이 미리 계산해 볼 때 (난수 안 씀)
  function push(s, i, pref, opts) {
    if (s.moves <= 0) return { ok: false };
    const t = target(s, i, pref);
    if (!t) return { ok: false };
    const o = opts || {};
    const moved = [];
    for (let k = t.to; k !== i; k -= t.dir) { s.slots[k] = s.slots[k - t.dir]; moved.push({ id: s.slots[k].id, from: k - t.dir, to: k }); }
    s.slots[i] = null;
    if (!s.mission && s.offer) chooseMission(s, 0);
    s.moves--; s.pushes++;
    const r = { ok: true, dir: t.dir, moved, cleared: [], placed: [], wind: null, mission: null, phase2: false };
    const done = doneWires(s);
    if (done.length) {
      r.cleared = done.map((w) => ({ wire: w, color: wireSlots(s, w).find(Boolean).c, ids: wireSlots(s, w).filter(Boolean).map((b) => b.id) }));
      for (const w of done) for (let k = 0; k < s.P.lineLen; k++) s.slots[w * s.P.lineLen + k] = null;
      s.cleared += done.length;
      if (!s.phase2 && s.cleared >= s.P.phase2At) { s.phase2 = true; r.phase2 = true; } s.score += done.length * s.P.clearScore * done.length; s.moves += done.length * s.P.clearBonus;
      if (!o.noRefill) for (let k = 0; k < done.length; k++) { for (let tries = 0; tries < 8; tries++) { const p = refill(s); r.placed.push(...p); if (!doneWires(s).length) break; for (const i2 of p) s.slots[i2] = null; r.placed = r.placed.filter((x) => !p.includes(x)); } }
    }
    // 미션 판정 (바람보다 먼저: 바람이 부는 그 밀기에서 정리해도 인정)
    if (s.mission) {
      const m = s.mission;
      const ok = (m.kind === 'wind' && done.length >= 1) || (m.kind === 'double' && done.length >= 2) ||
        (m.kind === 'big' && moved.length >= 4) || (m.kind === 'cross' && moved.some((x) => wireOf(s, x.from) !== wireOf(s, x.to)));
      if (ok) {
        s.moves += m.bonus; s.missionsDone++; r.mission = { kind: m.kind, ok: true, bonus: m.bonus }; newMission(s);
      } else if (s.pushes >= m.until) { r.mission = { kind: m.kind, ok: false }; newMission(s); }
    }
    s.windIn--;
    if (s.windIn <= 0) {
      const ws = windWires(s);
      ws.forEach((w) => blow(s, w));
      r.wind = { wire: ws[0], wires: ws };
      s.windIn = s.P.windEvery;
      pickWind(s, !!o.noRefill);
    }
    return r;
  }

  // 지금 한 번 밀면 정리되는 줄들 (남은 밀기가 적을 때 화면이 흰 테두리로 알려 줌). 상태는 건드리지 않고 복사본으로 계산
  function clearableWires(s) {
    const out = new Set();
    s.slots.forEach((b, i) => {
      if (!b || !target(s, i, 1)) return;
      [-1, 1].forEach((pref) => {
        const c = Object.assign({}, s, { slots: s.slots.map((x) => x && { id: x.id, c: x.c }) });
        const r = push(c, i, pref, { noRefill: true });
        if (r.ok) r.cleared.forEach((x) => out.add(x.wire));
      });
    });
    return Array.from(out).sort((a, b) => a - b);
  }

  // 연속 기록: 오늘의 배치를 한 날짜(YYYYMMDD) 기준. 어제까지 이어졌으면 +1, 오늘 이미 했으면 그대로, 하루 이상 빠지면 1부터
  function dayNum(d) { return Math.round(Date.UTC(Math.floor(d / 10000), Math.floor(d / 100) % 100 - 1, d % 100) / 86400000); }
  function nextStreak(prev, lastDay, today) {
    if (!lastDay) return 1;
    const gap = dayNum(today) - dayNum(lastDay);
    if (gap === 0) return Math.max(prev, 1);
    return gap === 1 ? prev + 1 : 1;
  }
  // 오늘 기준으로 보여 줄 연속 일수: 어제나 오늘 했으면 유지, 더 오래됐으면 0
  function liveStreak(prev, lastDay, today) {
    if (!lastDay) return 0;
    return dayNum(today) - dayNum(lastDay) <= 1 ? prev : 0;
  }

  const over = (s) => s.moves <= 0;
  // 바람 예고: 다음 밀기 뒤에 바람이 분다
  const windWarning = (s) => (s.windIn <= 1 ? windWires(s) : []);

  return { chooseMission, snapshot, restore, encodeChallenge, decodeChallenge, windWires, clearableWires, nextStreak, liveStreak, makeRng, paramsFrom, newRun, wireOf, wireSlots, wireDone, doneWires, target, push, over, windWarning };
});
