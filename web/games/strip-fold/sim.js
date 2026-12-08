// 색띠 접기 — 자동 플레이 봇 (밸런스 도구 · 테스트 · 봇 플레이 다시보기가 같이 쓴다)
// 봇은 "꽤 잘하는 사람": 목표 색이 되는 접는 순서를 끝까지 찾아서 그대로 접는다.
// 생각하는 시간은 칸이 많을수록 길게 (thinkBase + 남은 칸 × thinkPerCell 초) 시뮬레이션한다.
// 브라우저에서도 불러짐 (봇 플레이 다시보기: 주소 끝에 ?bot)
const L = typeof require === 'function' ? require('./logic.js') : window.StripFoldLogic;

// 목표 색 한 칸이 되는 접기 순서 (없으면 null). 같은 모양은 한 번만 따진다.
function solve(strip, goal, seen) {
  seen = seen || new Set();
  if (strip.length === 1) return strip[0] === goal ? [] : null;
  const key = strip.join('');
  if (seen.has(key)) return null;
  seen.add(key);
  for (let i = 1; i < strip.length; i++) {
    const rest = solve(L.fold(strip, i), goal, seen);
    if (rest) return [i].concat(rest);
  }
  return null;
}

// 봇이 지금 접을 선 하나 (계획이 없으면 처음 띠로 되돌리기 'reset')
function nextMove(s) {
  const path = solve(s.strip, s.cur.goal);
  if (path) return { line: path[0], left: path.length };
  return { reset: true };
}

function simulate(P, opts = {}) {
  const runs = opts.runs || 300, seed = opts.seed || 1;
  let solved = 0, score = 0, starSum = 0, wrongSum = 0, bossSolved = 0, bestCombo = 0;
  for (let i = 0; i < runs; i++) {
    const s = L.newRun(seed * 100003 + i);
    let guard = 0;
    while (!s.over && guard++ < 2000) {
      const m = nextMove(s);
      const think = P.thinkBase + s.strip.length * P.thinkPerCell;
      L.tick(s, think);
      if (s.over) break;
      if (m.reset) L.reset(s); else {
        const wasBoss = s.cur.boss;
        const r = L.tryFold(s, m.line);
        if (r.solved && wasBoss) bossSolved++;
      }
    }
    solved += s.solved; score += s.score; starSum += L.stars(s.score); wrongSum += s.wrong; bestCombo += s.bestCombo || 0;
  }
  return {
    avgSolved: solved / runs,
    avgScore: score / runs,
    avgStars: starSum / runs,
    avgWrong: wrongSum / runs,
    avgBossSolved: bossSolved / runs,
    avgBestCombo: bestCombo / runs,
  };
}

if (typeof module === 'object' && module.exports) module.exports = { simulate, solve, nextMove };
else window.StripFoldSim = { simulate, solve, nextMove };
