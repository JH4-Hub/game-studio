// 색종이 걷기 — 게임 규칙 (화면과 분리: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PaperPeelLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 바닥 그림 8×8 (.은 바탕). 글자 → 색은 화면(game.js)이 정한다
  const PICS = [
    { key: 'sunflower', rows: ['..y..y..', '.yyyyyy.', 'yyookoyy', '.yokkoy.', 'yyookoyy', '.yyyyyy.', '...gg...', '..gggg..'] },
    { key: 'house', rows: ['...rr...', '..rrrr..', '.rrrrrr.', 'rrrrrrrr', '.wwwwww.', '.wbwwbw.', '.wwwkww.', '.wwwkww.'] },
    { key: 'fish', rows: ['........', '..bbbb.b', '.bbbbbbb', 'bbwkbbbb', '.bbbbbbb', '..bbbb.b', '........', 'oo..oo..'] },
    { key: 'heart', rows: ['.rr..rr.', 'rrrrrrrr', 'rrrrrrrr', 'rrwrrrrr', '.rrrrrr.', '..rrrr..', '...rr...', '........'] },
    { key: 'tree', rows: ['...gg...', '..gggg..', '.gggggg.', 'gggggggg', '.gggggg.', 'gggggggg', '...oo...', '...oo...'] },
  ];
  const COLORS = 5; // 0 빨강 1 파랑 2 노랑 3 초록 4 보라
  const N = 8;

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

  // ---- 기하: 회전한 직사각형 ----
  function corners(c) {
    const co = Math.cos(c.rot), si = Math.sin(c.rot), hw = c.w / 2, hh = c.h / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [c.x + x * co - y * si, c.y + x * si + y * co]);
  }
  function overlap(a, b) { // SAT: 두 직사각형이 실제로 겹치는가
    const pa = corners(a), pb = corners(b);
    for (const poly of [pa, pb]) {
      for (let i = 0; i < 4; i++) {
        const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % 4];
        const nx = y1 - y2, ny = x2 - x1;
        let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
        for (const [x, y] of pa) { const d = x * nx + y * ny; minA = Math.min(minA, d); maxA = Math.max(maxA, d); }
        for (const [x, y] of pb) { const d = x * nx + y * ny; minB = Math.min(minB, d); maxB = Math.max(maxB, d); }
        const len = Math.hypot(nx, ny) || 1;
        if ((maxA < minB || maxB < minA) || Math.min(maxA, maxB) - Math.max(minA, minB) < 0.012 * len) return false;
      }
    }
    return true;
  }
  function contains(c, px, py) {
    const co = Math.cos(-c.rot), si = Math.sin(-c.rot), dx = px - c.x, dy = py - c.y;
    const x = dx * co - dy * si, y = dx * si + dy * co;
    return Math.abs(x) <= c.w / 2 && Math.abs(y) <= c.h / 2;
  }

  function layout(P, rand) {
    const cols = 4, rows = 4, slots = [];
    for (let i = 0; i < cols * rows; i++) slots.push(i);
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const pick = slots.slice(0, P.sheets);
    const colors = [];
    while (colors.length < P.sheets) { const bag = [0, 1, 2, 3, 4]; for (let i = 4; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; } colors.push(...bag); }
    const zs = pick.map((_, i) => i);
    for (let i = zs.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [zs[i], zs[j]] = [zs[j], zs[i]]; }
    return pick.map((slot, i) => ({
      id: i, c: colors[i], z: zs[i], gone: false,
      x: ((slot % cols) + 0.5) / cols + (rand() - 0.5) * 0.12,
      y: (Math.floor(slot / cols) + 0.5) / rows + (rand() - 0.5) * 0.12,
      w: 0.36 + rand() * 0.1, h: 0.34 + rand() * 0.1, rot: (rand() - 0.5) * 1.0,
    }));
  }

  function newRun(P, seed, picIndex) {
    const rand = makeRng(seed);
    let best = null;
    for (let tries = 0; tries < 30; tries++) { // 겹침이 충분하고 처음부터 비어 있는 곳이 적은 배치를 고른다
      const sheets = layout(P, rand);
      const deg = sheets.map((a) => sheets.filter((b) => b !== a && overlap(a, b)).length);
      const lone = deg.filter((d) => d === 0).length;
      const avg = deg.reduce((x, y) => x + y, 0) / deg.length;
      const pic = PICS[picIndex == null ? Math.floor(rand() * PICS.length) : picIndex % PICS.length];
      const score = avg - lone * 3;
      if (!best || score > best.score) best = { sheets, pic, score };
      if (lone === 0 && avg >= 2.6) { best = { sheets, pic, score }; break; }
    }
    const s = { P, seed, rand, sheets: best.sheets, pic: best.pic, t: 0, score: 0, combo: 0, bestCombo: 0,
      removed: 0, mistakes: 0, order: 0, windIn: P.windEvery, winds: 0, phase: 'play', over: [] };
    for (const a of s.sheets) s.over[a.id] = s.sheets.filter((b) => b !== a && overlap(a, b)).map((b) => b.id);
    s.order = pickOrder(s, -1);
    s.next = pickOrder(s, s.order);
    return s;
  }

  function pickOrder(s, not) {
    const have = [...new Set(s.sheets.filter((a) => !a.gone).map((a) => a.c))];
    if (!have.length) return -1;
    const pool = have.filter((c) => c !== not);
    const from = pool.length ? pool : have;
    return from[Math.floor(s.rand() * from.length)];
  }

  const alive = (s) => s.sheets.filter((a) => !a.gone);
  function isCovered(s, id) {
    const a = s.sheets[id];
    return s.over[id].some((j) => !s.sheets[j].gone && s.sheets[j].z > a.z);
  }
  // 이 종이를 덮고 있는(위에 얹힌) 종이 id 목록
  const coverersOf = (s, id) => s.over[id].filter((j) => !s.sheets[j].gone && s.sheets[j].z > s.sheets[id].z);
  const freeIds = (s) => alive(s).filter((a) => !isCovered(s, a.id)).map((a) => a.id);
  const timeLeft = (s) => Math.max(0, s.P.duration - s.t);

  // 바닥 그림이 드러난 칸: 칸 한가운데를 덮는 종이가 없으면 드러남
  function cellRevealed(s, cx, cy) {
    const px = (cx + 0.5) / N, py = (cy + 0.5) / N;
    return !alive(s).some((a) => contains(a, px, py));
  }
  function revealInfo(s) {
    let total = 0, shown = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (s.pic.rows[y][x] === '.') continue;
      total++; if (cellRevealed(s, x, y)) shown++;
    }
    return { total, shown, pct: total ? shown / total : 1 };
  }

  // 그림 가로줄 중 칠할 칸이 전부 드러난 줄 번호들
  function doneRows(s) {
    const out = [];
    s.pic.rows.forEach((row, y) => {
      let any = false, all = true;
      [...row].forEach((ch, x) => { if (ch === '.') return; any = true; if (!cellRevealed(s, x, y)) all = false; });
      if (any && all) out.push(y);
    });
    return out;
  }

  // 탭: 'order'(주문 색 걷음) · 'plain'(걷음, 주문 아님) · 'covered'(덮여 있음, 감점) · 'none'
  function tap(s, id) {
    if (s.phase !== 'play') return { type: 'none' };
    const a = s.sheets[id];
    if (!a || a.gone) return { type: 'none' };
    const P = s.P;
    if (isCovered(s, id)) {
      s.t += P.penalty; s.combo = 0; s.mistakes++;
      if (s.t >= P.duration) { s.t = P.duration; s.phase = 'lost'; }
      return { type: 'covered', lost: P.penalty, by: coverersOf(s, id) };
    }
    const rowsBefore = doneRows(s);
    a.gone = true; s.removed++;
    let gain = P.baseScore, type = 'plain';
    if (a.c === s.order) {
      s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo);
      gain += P.comboScore * Math.min(s.combo, P.comboCap); type = 'order';
      s.order = alive(s).some((b) => b.c === s.next) ? s.next : pickOrder(s, a.c);
    } else {
      s.combo = 0;
      if (s.order !== -1 && !alive(s).some((b) => b.c === s.order)) s.order = alive(s).some((b) => b.c === s.next) ? s.next : pickOrder(s, -1);
    }
    if (s.next === s.order || !alive(s).some((b) => b.c === s.next)) s.next = pickOrder(s, s.order);
    const newRows = doneRows(s).filter((y) => !rowsBefore.includes(y));
    const rowBonus = newRows.length * (s.P.rowBonus == null ? 10 : s.P.rowBonus);
    s.score += gain + rowBonus;
    const res = { type, gain, combo: s.combo, color: a.c, newRows, rowBonus };
    if (!alive(s).length) {
      s.phase = 'won'; res.bonus = Math.ceil(timeLeft(s)) * s.P.timeScore; s.score += res.bonus;
    }
    return res;
  }

  // 바람: 겹친 종이 쌍의 위아래를 맞바꾼다. 반환: 바뀐 종이 id 목록
  function wind(s) {
    const pairs = [];
    for (const a of alive(s)) for (const j of s.over[a.id]) if (j > a.id && !s.sheets[j].gone) pairs.push([a.id, j]);
    const used = new Set(), swapped = [];
    for (let n = 0; n < s.P.windSwaps && pairs.length; n++) {
      const k = Math.floor(s.rand() * pairs.length);
      const [i, j] = pairs.splice(k, 1)[0];
      if (used.has(i) || used.has(j)) { n--; if (!pairs.length) break; continue; }
      used.add(i); used.add(j);
      const A = s.sheets[i], B = s.sheets[j]; [A.z, B.z] = [B.z, A.z]; swapped.push(i, j);
    }
    s.winds++;
    return swapped;
  }

  // 시간 흐름. 반환: { wind: 바뀐 id 목록 | null }
  function tick(s, dt) {
    if (s.phase !== 'play') return { wind: null };
    s.t += dt; s.windIn -= dt;
    let w = null;
    if (s.windIn <= 0) { s.windIn += s.P.windEvery; w = wind(s); }
    if (s.t >= s.P.duration) { s.t = s.P.duration; s.phase = 'lost'; }
    return { wind: w };
  }

  return { PICS, N, COLORS, makeRng, paramsFrom, corners, newRun, isCovered, coverersOf, freeIds, alive, timeLeft, revealInfo, cellRevealed, doneRows, tap, wind, tick, pickOrder };
});
