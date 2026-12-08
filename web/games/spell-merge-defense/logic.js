// 도깨비 주문 디펜스 — 게임 규칙 (DOM 없음: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SpellDefenseLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ELEMENTS = {
    fire:    { name: '불',   ch: '불', color: '#ff6b4a' },
    water:   { name: '물',   ch: '물', color: '#4aa8ff' },
    grass:   { name: '풀',   ch: '풀', color: '#5ed07a' },
    wind:    { name: '바람', ch: '바', color: '#7fe3d6' },
    light:   { name: '빛',   ch: '빛', color: '#ffe066' },
    dark:    { name: '어둠', ch: '암', color: '#9a78e0' },
    thunder: { name: '번개', ch: '번', color: '#ffa726' },
    earth:   { name: '대지', ch: '땅', color: '#b58d5c' },
    ice:     { name: '얼음', ch: '얼', color: '#a8e6ff' },
    poison:  { name: '독',   ch: '독', color: '#c3e04a' },
  };
  const COUNTER = { fire: 'water', water: 'fire', grass: 'wind', wind: 'grass', light: 'dark', dark: 'light', thunder: 'earth', earth: 'thunder', ice: 'poison', poison: 'ice' };
  // 등급: 같은 등급끼리 합성하면 승급, 조합식에 맞으면 한 번 더 승급
  const GRADES = [
    { name: '일반', color: '#ffffff' }, { name: '고급', color: '#8af0a0' }, { name: '희귀', color: '#6ab8ff' },
    { name: '영웅', color: '#c58bff' }, { name: '전설', color: '#ffd166' },
  ];
  const MAX_GRADE = GRADES.length - 1;
  // 조합식: 서로 다른(상성 아닌) 원소 둘을 합치면 이름 있는 주문이 되어 더 강해진다
  const RECIPES = [
    { id: 'wildfire', name: '산불', a: 'fire', b: 'grass' },
    { id: 'firestorm', name: '화염폭풍', a: 'fire', b: 'wind' },
    { id: 'lifewater', name: '생명수', a: 'water', b: 'grass' },
    { id: 'rainstorm', name: '폭풍우', a: 'water', b: 'wind' },
    { id: 'inkwave', name: '먹물 파도', a: 'water', b: 'dark' },
    { id: 'sunshine', name: '햇살', a: 'light', b: 'grass' },
    { id: 'thunderrain', name: '뇌우', a: 'thunder', b: 'water' },
    { id: 'lava', name: '용암', a: 'earth', b: 'fire' },
    { id: 'blackflame', name: '흑염', a: 'dark', b: 'fire' },
    { id: 'flare', name: '섬광불', a: 'light', b: 'fire' },
    { id: 'thorn', name: '가시덤불', a: 'dark', b: 'grass' },
    { id: 'rainbow', name: '무지개', a: 'light', b: 'water' },
    { id: 'frostwind', name: '서리바람', a: 'ice', b: 'wind' },
    { id: 'blizzard', name: '눈보라', a: 'ice', b: 'water' },
    { id: 'steam', name: '증기', a: 'ice', b: 'fire' },
    { id: 'aurora', name: '오로라', a: 'ice', b: 'light' },
    { id: 'miasma', name: '독안개', a: 'poison', b: 'wind' },
    { id: 'toxicweed', name: '독초', a: 'poison', b: 'grass' },
    { id: 'plague', name: '역병', a: 'poison', b: 'dark' },
    { id: 'sandstorm', name: '모래폭풍', a: 'earth', b: 'wind' },
    { id: 'mud', name: '진흙', a: 'earth', b: 'water' },
    { id: 'crystal', name: '수정', a: 'light', b: 'earth' },
    { id: 'stormbolt', name: '벼락폭풍', a: 'thunder', b: 'wind' },
  ];
  function findRecipe(x, y) { return RECIPES.find((r) => (r.a === x && r.b === y) || (r.a === y && r.b === x)) || null; }

  const START_POOL = ['fire', 'water', 'grass', 'wind', 'light', 'dark'];

  // 지도·해금 (코인으로 구매, 저장은 화면이 담당)
  const MAPS = {
    field:   { name: '풀밭 길',   lenAdd: 0,  hpMult: 1,    coinMult: 1,   cost: 0 },
    volcano: { name: '화산 협곡', lenAdd: -2, hpMult: 1.15, coinMult: 1.8, cost: 60 },
  };
  const SPELL_COST = { thunder: 30, earth: 30, ice: 40, poison: 40 };

  const GOBLIN_NAMES = ['콩도깨비', '털도깨비', '뿔도깨비', '방망이 도깨비', '그림자 도깨비'];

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

  function pick(s, arr) { return arr[Math.floor(s.rand() * arr.length)]; }

  function newSpell(s) {
    const P = s.P;
    return { id: s.nextId++, el: pick(s, s.pool), power: P.spellPower + Math.floor(s.rand() * (P.spellSpread + 1)), range: 1, merged: 0, grade: 0 };
  }

  // opts: { pool: 해금된 원소 목록, map: 지도 id }
  function newRun(P, seed, opts = {}) {
    const map = MAPS[opts.map] || MAPS.field;
    const s = {
      P, seed, rand: makeRng(seed), pool: (opts.pool || START_POOL).slice(), mapId: opts.map || 'field', map,
      len: P.trackLen + map.lenAdd, hearts: P.hearts, turn: 0, spawned: 0, kills: 0, merges: 0, recipes: [], topGrade: 0, shots: 0, leaks: 0, bossHits: 0,
      goblins: [], hand: [], nextId: 1, phase: 'play',
    };
    for (let i = 0; i < P.handSize; i++) s.hand.push(newSpell(s));
    spawnDue(s);
    return s;
  }

  function spawnDue(s) {
    const P = s.P;
    while (s.spawned < P.goblins && s.turn >= s.spawned * P.spawnGap) {
      const i = s.spawned, boss = (i + 1) % P.bossEvery === 0, big = !boss && (i + 1) % P.bigEvery === 0;
      const hp = Math.round((P.goblinHpBase + P.goblinHpGrowth * i) * s.map.hpMult * (boss ? P.bossHpMult : big ? P.bigHpMult : 1));
      s.goblins.push({ id: i + 1, el: pick(s, s.pool), hp, maxHp: hp, pos: s.len, big, boss, atk: 0, name: boss ? '우두머리 도깨비' : big ? '큰 도깨비' : GOBLIN_NAMES[i % GOBLIN_NAMES.length] });
      s.spawned++;
    }
  }

  // 문에서 가까운 순
  function nearest(s) { return s.goblins.slice().sort((a, b) => a.pos - b.pos || a.id - b.id); }

  // 우두머리가 문 앞에 있으면 다음 공격까지 남은 턴 (아직 오는 중이면 0)
  function bossCountdown(s, g) { return g.boss && g.pos <= 1 ? s.P.bossHitEvery - g.atk : 0; }

  // 다음 턴이 끝날 때 우두머리가 나타나면 true (예고 배너용, 규칙은 안 바뀜)
  function bossIncoming(s) {
    const P = s.P, i = s.spawned;
    return i < P.goblins && (i + 1) % P.bossEvery === 0 && s.turn < i * P.spawnGap && s.turn + 1 >= i * P.spawnGap;
  }

  function damageOf(spell, g) {
    const mult = spell.el === COUNTER[g.el] ? 2 : 1;
    return { mult, dmg: Math.round(spell.power * mult) };
  }

  // 쏘면 맞는 도깨비들 (실제로 깎이는 양 포함)
  // targetId 가 있으면 그 도깨비를 먼저 맞히고, 남는 범위는 문에서 가까운 순으로 채운다
  function previewShot(s, idx, targetId) {
    const sp = s.hand[idx];
    let order = nearest(s);
    const t = targetId ? order.find((g) => g.id === targetId) : null;
    if (t) order = [t].concat(order.filter((g) => g !== t));
    return order.slice(0, sp.range).map((g) => {
      const d = damageOf(sp, g);
      return { id: g.id, mult: d.mult, dmg: d.dmg, kills: d.dmg >= g.hp };
    });
  }

  // 합성 결과 미리보기
  function previewMerge(s, i, j) {
    const a = s.hand[i], b = s.hand[j], P = s.P;
    const hi = a.power >= b.power ? a : b;
    const ga = a.grade || 0, gb = b.grade || 0;
    const range0 = Math.max(a.range, b.range);
    const mk = (kind, label, el, power, range, steps, extra) => {
      const grade = Math.min(MAX_GRADE, Math.max(ga, gb) + steps);
      const up = grade - Math.max(ga, gb);
      const pw = Math.max(1, Math.round(power * (1 + P.gradeBonus * up)));
      return Object.assign({ kind, label, spell: { el, power: pw, range, merged: Math.max(a.merged, b.merged) + 1, grade } }, extra || {});
    };
    const same = ga === gb ? 1 : 0; // 같은 등급끼리면 승급
    if (a.el === b.el) return mk('boost', '강화', a.el, (a.power + b.power) * P.boostMult, range0, same);
    if (COUNTER[a.el] === b.el) return mk('cancel', '상쇄', hi.el, Math.abs(a.power - b.power) * P.cancelMult + 1, range0, 0);
    const r = findRecipe(a.el, b.el);
    const wide = (a.power + b.power) * P.wideMult;
    if (r) return mk('recipe', r.name, hi.el, wide * P.recipeMult, Math.min(P.rangeCap, range0 + P.rangeBonus), same + 1, { recipe: r });
    return mk('wide', '광범위', hi.el, wide, Math.min(P.rangeCap, range0 + P.rangeBonus), same);
  }

  function endTurn(s, ev) {
    s.turn++;
    ev.leaked = 0; ev.bossHits = 0;
    for (const g of s.goblins) {
      if (g.boss && g.pos <= 1) { // 우두머리는 문 앞에서 멈춰 서서 N턴마다 하트를 때린다 (잡기 전엔 안 사라짐)
        g.pos = 1; g.atk++;
        if (g.atk >= s.P.bossHitEvery) { g.atk = 0; s.hearts--; s.bossHits++; ev.bossHits++; }
        continue;
      }
      if ((g.big || g.boss) && s.turn % 2 === 1) continue; // 큰 도깨비·우두머리는 두 턴에 한 칸
      g.pos -= 1;
      if (g.boss && g.pos < 1) g.pos = 1;
    }
    const keep = [];
    for (const g of s.goblins) {
      if (g.pos <= 0) { s.hearts--; s.leaks++; ev.leaked++; } else keep.push(g);
    }
    s.goblins = keep;
    spawnDue(s);
    if (s.hearts <= 0) { s.hearts = 0; s.phase = 'lost'; }
    else if (s.spawned >= s.P.goblins && s.goblins.length === 0) s.phase = 'won';
    return ev;
  }

  function shoot(s, idx, targetId) {
    const hits = previewShot(s, idx, targetId);
    const ev = { type: 'shoot', idx, hits, kills: 0 };
    for (const h of hits) {
      const g = s.goblins.find((x) => x.id === h.id);
      g.hp -= h.dmg;
      if (g.hp <= 0) { s.kills++; ev.kills++; }
    }
    s.goblins = s.goblins.filter((g) => g.hp > 0);
    s.hand[idx] = newSpell(s);
    s.shots++;
    return endTurn(s, ev);
  }

  function merge(s, i, j) {
    const m = previewMerge(s, i, j);
    const sp = m.spell; sp.id = s.nextId++;
    s.hand[i] = sp;
    s.hand[j] = newSpell(s);
    s.merges++;
    if (m.recipe) s.recipes.push(m.recipe.id);
    s.topGrade = Math.max(s.topGrade, sp.grade);
    return endTurn(s, { type: 'merge', i, j, kind: m.kind, label: m.label, recipe: m.recipe || null, spell: sp });
  }

  // 판이 끝났을 때 받는 코인
  function coinsFor(s) {
    return Math.round((s.kills + (s.phase === 'won' ? s.P.winBonus : 0)) * s.map.coinMult);
  }

  // ----- 저장 데이터(해금) : 순수 함수 -----
  function defaultSave() { return { coins: 0, spells: START_POOL.slice(), maps: ['field'], best: 0, perfect: 0, found: [], topGrade: 0, clears: 0 }; }
  // 판 결과를 저장 데이터에 반영하고 코인·새 기록을 돌려준다
  function applyResult(save, s) {
    const coins = coinsFor(s);
    const prevBest = save.best, newFound = [];
    save.coins += coins;
    save.best = Math.max(save.best, s.kills);
    for (const id of s.recipes) if (!save.found.includes(id)) { save.found.push(id); newFound.push(id); }
    const won = s.phase === 'won', perfect = won && s.hearts === s.P.hearts;
    if (won) save.clears++;
    if (perfect) save.perfect++;
    const newTop = s.topGrade > save.topGrade;
    save.topGrade = Math.max(save.topGrade, s.topGrade);
    return { coins, newBest: s.kills > prevBest, newFound, perfect, newTop };
  }
  function buy(save, kind, id) {
    const cost = kind === 'spell' ? SPELL_COST[id] : (MAPS[id] || {}).cost;
    const list = kind === 'spell' ? save.spells : save.maps;
    if (cost === undefined || list.includes(id) || save.coins < cost) return false;
    save.coins -= cost; list.push(id); return true;
  }

  return { GRADES, MAX_GRADE, RECIPES, findRecipe, applyResult, ELEMENTS, COUNTER, START_POOL, MAPS, SPELL_COST, makeRng, paramsFrom, newRun, nearest, bossCountdown, bossIncoming, damageOf, previewShot, previewMerge, shoot, merge, coinsFor, defaultSave, buy };
});
