// 심해 낚싯줄 — 자동 플레이 시뮬레이터 (밸런스 도구와 테스트가 사용)
// 봇은 "꽤 잘하는 사람": 해파리가 지나갈 타이밍을 미리 계산해 안전할 때 가장 깊은 곳까지 내린다.
const L = typeof require === 'function' ? require('./logic.js') : window.DeepLineLogic;

const DT = 1 / 30;
const TARGETS = [0.3, 0.55, 0.8, 0.95];

// 깊이 target 까지 내렸다 올라오는 동안 해파리와 만나는지 (여유 margin 포함)
function safe(s, target, margin) {
  const P = s.P, reach = L.HOOK_R + P.jellySize + margin;
  const tDown = target / P.downSpeed, tUp = target / P.upSpeed;
  for (const j of s.jelly) {
    const dy = Math.abs(j.by - target);
    // 내려가며 지나는 시각과 올라오며 지나는 시각 (해파리 깊이 j.by 가 target 안쪽일 때)
    if (j.by > target + reach) continue;
    const t1 = j.by / P.downSpeed, t2 = tDown + (target - j.by) / P.upSpeed;
    for (const t of [t1, t2, (t1 + t2) / 2]) {
      let x = j.x + j.vx * t; x = ((x + 0.08) % 1.16 + 1.16) % 1.16 - 0.08;
      if (Math.abs(x - L.HOOK_X) < reach + 0.03 && (t !== (t1 + t2) / 2 || dy < reach)) return false;
    }
    // 해파리 주변을 오가는 동안 계속 겹치는지 대략 확인
    for (let t = t1; t <= t2; t += 0.15) {
      let x = j.x + j.vx * t; x = ((x + 0.08) % 1.16 + 1.16) % 1.16 - 0.08;
      const depthAt = t <= tDown ? t * P.downSpeed : target - (t - tDown) * P.upSpeed;
      if (Math.abs(x - L.HOOK_X) < reach && Math.abs(depthAt - j.by) < reach) return false;
    }
  }
  return true;
}

// 매 프레임 호출: 지금 누를까? (bot: {target})
function decide(s, bot) {
  if (s.phase === 'idle') {
    bot.target = null;
    if (s.cool > 0 || s.time <= 0) return false;
    // 사람처럼: 던지기 전에 잠깐 쉬고(반응 시간), 해파리 위치를 눈대중으로 판단(오차)
    bot.wait = (bot.wait == null ? 0.5 + bot.rng() * 1.0 : bot.wait) - DT;
    if (bot.wait > 0) return false;
    bot.wait = null;
    const margin = -0.09 + bot.rng() * 0.14;
    for (let i = TARGETS.length - 1; i >= 0; i--) {
      const T = TARGETS[i];
      if ((T / s.P.downSpeed + T / s.P.upSpeed) > s.time + 1.5) continue;
      if (bot.rng() < 0.25 && i > 0) continue; // 가끔 욕심을 줄임
      if (safe(s, T, margin)) { bot.target = T; return true; }
    }
    return false;
  }
  if (s.phase === 'down') return bot.target != null && s.depth < bot.target;
  return false;
}

function play(P, seed) {
  const s = L.newRun(P, seed), bot = { target: null, wait: null, rng: L.makeRng(seed ^ 0x9e3779b9) };
  for (let i = 0; i < 60 * 30 * 3 && !s.over; i++) L.step(s, DT, decide(s, bot));
  return s;
}

function simulate(P, opts) {
  const runs = (opts && opts.runs) || 400, seed = (opts && opts.seed) || 1;
  let score = 0, casts = 0, cuts = 0, deep = 0, all = 0;
  for (let r = 0; r < runs; r++) {
    const s = play(P, seed * 100003 + r);
    score += s.score; casts += s.casts; cuts += s.cuts;
    deep += s.bankedByKind[2]; all += s.bankedByKind[0] + s.bankedByKind[1] + s.bankedByKind[2];
  }
  return { avgScore: score / runs, cutRate: casts ? cuts / casts : 0, deepShare: all ? deep / all : 0, avgCasts: casts / runs };
}

const api = { simulate, decide, play, TARGETS };
if (typeof module === 'object' && module.exports) module.exports = api;
else window.DeepLineSim = api;
