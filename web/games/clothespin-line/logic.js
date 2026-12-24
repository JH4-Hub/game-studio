// 빨래줄 집게 — 규칙 (DOM 없음, 브라우저·Node 공용). 난수는 씨앗 있는 난수.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ClothespinLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 빨래 종류: 무게(클수록 잘 안 기움), 마르는 시간(초), 점수
  const TYPES = {
    sock:    { id: 'sock',    weight: 1.5, dry: 5,  pts: 10 },
    towel:   { id: 'towel',   weight: 1.0, dry: 7,  pts: 20 },
    shirt:   { id: 'shirt',   weight: 0.8, dry: 9,  pts: 30 },
    blanket: { id: 'blanket', weight: 0.5, dry: 14, pts: 60 },
  };
  const SLOTS = 6;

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

  function pickType(s) {
    const late = Math.min(1, s.t / s.P.duration);
    const w = [['sock', 3], ['towel', 3], ['shirt', 2], ['blanket', 0.6 + 1.6 * late]];
    let sum = 0; for (const x of w) sum += x[1];
    let r = s.rand() * sum;
    for (const [id, v] of w) { r -= v; if (r <= 0) return TYPES[id]; }
    return TYPES.towel;
  }
  function newCloth(s) {
    const type = pickType(s);
    return { type: type.id, tilt: 0, pinned: false, dry: 0, lean: 1 };
  }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), t: 0, lives: P.lives, pins: P.pins, pinMax: P.pins, extraPins: 0, score: 0,
      wind: { v: 0, target: 0, next: 2, pending: 0 },
      rain: { eta: P.rainFirst, active: false, until: 0 },
      slots: [], over: false, reason: '', collected: 0, flown: 0, chainT: -99, bonus: 0, chains: 0, wasted: 0, finale: false, finaleBonus: 0, events: [] };
    for (let i = 0; i < SLOTS; i++) s.slots.push({ cloth: newCloth(s), wait: 0 });
    // 처음엔 바람이 약하게 시작해 첫 집게를 여유 있게
    s.wind.target = 0.35;
    return s;
  }

  // 바람 세기 상한: 시간이 갈수록 커짐
  const windMax = (s) => s.P.windBase + s.P.windGrowth * Math.min(1, s.t / s.P.duration);

  function step(s, dt) {
    if (s.over) return;
    s.t += dt;
    const P = s.P, w = s.wind;
    // 바람
    w.next -= dt;
    const gs = P.gustStart, inGust = gs > 0 && s.t >= gs && s.t < gs + P.gustLen;
    if (inGust !== !!s.gust) { s.gust = inGust; s.events.push({ type: inGust ? 'gustStart' : 'gustEnd' }); if (inGust) { w.next = 0; } w.pending = 0; }
    // 바람 예고: 바뀌기 1.5초 전에 다음 바람을 미리 정해 둠 (w.pending) — 화면이 흐린 화살표로 보여 줌
    if (!w.pending && w.next <= 1.5 && w.next > 0) {
      w.pending = inGust ? (w.target > 0 ? -1 : 1) * 0.85 * windMax(s)
        : (s.rand() < 0.5 ? -1 : 1) * (0.15 + 0.85 * s.rand()) * windMax(s);
    }
    if (w.next <= 0 && inGust) { // 돌풍 구간: 2.5초마다 방향이 뒤집힘
      w.next = 2.5;
      w.target = w.pending || (w.target > 0 ? -1 : 1) * 0.85 * windMax(s); w.pending = 0;
      s.events.push({ type: 'gust', dir: Math.sign(w.target) });
    } else if (w.next <= 0) {
      w.next = 2.5 + s.rand() * 3.5;
      const tg = w.pending || (s.rand() < 0.5 ? -1 : 1) * (0.15 + 0.85 * s.rand()) * windMax(s); w.pending = 0;
      w.target = tg;
      if (Math.abs(tg) > 0.6 * windMax(s)) s.events.push({ type: 'gust', dir: Math.sign(w.target) });
    }
    const dv = w.target - w.v, mv = 0.9 * dt;
    w.v += Math.abs(dv) < mv ? dv : Math.sign(dv) * mv;

    // 비구름
    const r = s.rain;
    if (r.active) {
      if (s.t >= r.until) { r.active = false; r.eta = P.rainGap * (0.8 + 0.4 * s.rand()); s.events.push({ type: 'rainEnd' }); }
    } else {
      const was = r.eta; r.eta -= dt;
      if (was > P.rainWarn && r.eta <= P.rainWarn) s.events.push({ type: 'rainWarn' });
      if (r.eta <= 0) {
        r.active = true; r.until = s.t + P.rainLen; r.eta = 0;
        s.events.push({ type: 'rain' });
        s.slots.forEach((sl, i) => {
          const c = sl.cloth;
          if (c && c.pinned && c.dry > 0) { s.wasted += c.dry >= 1 ? 1 : 0; c.dry = 0; s.events.push({ type: 'wet', i }); }
        });
      }
    }

    // 빨래
    const mag = Math.abs(w.v);
    for (let i = 0; i < s.slots.length; i++) {
      const sl = s.slots[i], c = sl.cloth;
      if (!c) {
        sl.wait -= dt;
        if (sl.wait <= 0) { sl.cloth = newCloth(s); s.events.push({ type: 'hang', i }); }
        continue;
      }
      if (c.pinned) {
        if (!r.active && c.dry < 1) {
          c.dry = Math.min(1, c.dry + dt / (TYPES[c.type].dry * P.dryScale));
          if (c.dry >= 1) s.events.push({ type: 'dry', i });
        }
        continue;
      }
      const T = TYPES[c.type];
      if (mag > 0.3) {
        c.lean = Math.sign(w.v) || c.lean;
        c.tilt += ((mag - 0.3) / 0.7) * dt / (P.tiltTime * T.weight);
      } else c.tilt = Math.max(0, c.tilt - 0.2 * dt);
      if (c.tilt >= 1) {
        s.slots[i] = { cloth: null, wait: P.respawn + 1 };
        s.lives--; s.flown++;
        s.events.push({ type: 'fly', i, lean: c.lean, kind: c.type });
        if (s.lives <= 0) { s.over = true; s.reason = 'lives'; s.events.push({ type: 'end' }); return; }
      }
    }
    const fs = P.duration - (P.finaleLen || 15);
    if (!s.finale && s.t >= fs) { s.finale = true; s.events.push({ type: 'finale' }); }
    if (s.t >= P.duration) { s.finaleBonus = s.pins * 10; s.score += s.finaleBonus; s.over = true; s.reason = 'time'; s.events.push({ type: 'end' }); }
  }

  // 빨래 탭: 안 물린 빨래 → 집게 물기 / 물린 빨래 → 걷기(절반 이상 말랐을 때)
  function tap(s, i) {
    if (s.over) return { ok: false };
    const sl = s.slots[i], c = sl && sl.cloth;
    if (!c) return { ok: false };
    if (!c.pinned) {
      if (s.pins <= 0) { s.events.push({ type: 'nopin', i }); return { ok: false, why: 'nopin' }; }
      s.pins--; c.pinned = true; c.tilt = 0;
      s.events.push({ type: 'pin', i });
      return { ok: true, action: 'pin' };
    }
    if (c.dry < 0.5) { s.events.push({ type: 'wetTap', i }); return { ok: false, why: 'wet' }; }
    const full = c.dry >= 1, base = TYPES[c.type].pts * (full ? 1 : 0.5);
    // 연속 보너스: 쌓인 보너스가 있으면 이번 걷기에 +50% 하나 쓴다
    const boosted = s.bonus > 0; if (boosted) s.bonus--;
    const pts = Math.round(base * (boosted ? 1.5 : 1));
    // 금빛을 3초 안에 또 걷으면(2장째부터) 다음 걷기용 보너스 +1 (최대 2)
    let gained = false;
    if (full) {
      if (s.t - s.chainT <= 3 && s.bonus < 2) { s.bonus++; s.chains++; gained = true; }
      s.chainT = s.t;
    }
    // 금빛 연속 걷기 성공 → 집게 +1 (최대 4개, 한 판 2번까지)
    let pinUp = false;
    if (gained && s.extraPins < 2 && s.pinMax < 4) { s.extraPins++; s.pinMax++; pinUp = true; }
    s.score += pts; s.pins += pinUp ? 2 : 1; s.collected++;
    s.slots[i] = { cloth: null, wait: s.P.respawn };
    s.events.push({ type: 'collect', i, pts, full, boosted, gained, pinUp });
    return { ok: true, action: 'collect', pts, full, boosted, gained, pinUp };
  }

  // 마르기까지 남은 초 (비 오는 동안은 멈추므로 대략값)
  function dryLeft(s, c) {
    if (!c || !c.pinned) return 0;
    return Math.max(0, (1 - c.dry) * TYPES[c.type].dry * s.P.dryScale);
  }

  // 날아가기까지 남은 초 (지금 바람이 계속된다고 가정한 대략값). 바람이 약하면 null
  function flyLeft(s, c) {
    if (!c || c.pinned) return null;
    const mag = Math.abs(s.wind.v);
    if (mag <= 0.3) return null;
    const rate = ((mag - 0.3) / 0.7) / (s.P.tiltTime * TYPES[c.type].weight);
    return Math.max(0, (1 - c.tilt) / rate);
  }
  // 지금 비가 오면 젖을 빨래인가 (집게 문 덜 마른 빨래)
  function willWet(s, c) { return !!(c && c.pinned && c.dry > 0 && c.dry < 1); }

  // 금빛 연속 창(3초) 동안 다음에 금빛이 될 빨래 칸 (없으면 -1)
  function nextGold(s) {
    if (s.over || s.t - s.chainT > 3) return -1;
    let best = -1, bl = 1e9;
    s.slots.forEach((sl, i) => { const c = sl.cloth; if (c && c.pinned && c.dry < 1) { const l = dryLeft(s, c); if (l < bl) { bl = l; best = i; } } });
    return best;
  }
  function drain(s) { const e = s.events; s.events = []; return e; }

  return { TYPES, SLOTS, makeRng, paramsFrom, newRun, step, tap, drain, windMax, dryLeft, flyLeft, willWet, nextGold };
});
