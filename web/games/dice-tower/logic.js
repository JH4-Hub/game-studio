// 주사위 탑 — 게임 규칙 (화면과 분리: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DiceTowerLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MONSTERS = ['이끼 방울', '돌 박쥐', '녹슨 투구', '잿빛 여우', '유리 덩이',
    '가시 껍질', '번개 깃털', '안개 눈알', '검은 촛불'];
  const BOSS = '탑지기';

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // balance.json → 평평한 수치 객체
  function paramsFrom(balance) {
    const p = {};
    for (const [k, v] of Object.entries(balance.params)) p[k] = v.value;
    return Object.assign(p, balance.fixed || {});
  }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), floor: 1, hp: P.playerHp, maxHp: P.playerHp,
      power: 0, turns: 0, floorTurns: 0, monster: null, dice: [], phase: 'assign' };
    spawn(s);
    roll(s);
    return s;
  }

  function spawn(s) {
    const P = s.P, f = s.floor, boss = f === P.floors;
    const hp = Math.round((P.monsterHpBase + P.monsterHpGrowth * (f - 1)) * (boss ? P.bossHpMult : 1));
    s.monster = { name: boss ? BOSS : MONSTERS[(f - 1) % MONSTERS.length], hp, maxHp: hp, boss, intent: 0, kind: f };
    s.floorTurns = 0;
    nextIntent(s);
  }

  function nextIntent(s) {
    const P = s.P;
    const base = Math.round(P.monsterAtkBase + P.monsterAtkGrowth * (s.floor - 1));
    s.monster.intent = Math.max(1, base + Math.floor(s.rand() * (P.atkSpread + 1)));
  }

  function roll(s) {
    s.dice = Array.from({ length: s.P.diceCount }, () => 1 + Math.floor(s.rand() * 6));
    s.phase = 'assign';
  }

  // assign: 주사위마다 'a'(공격) 또는 'd'(방어)
  function preview(s, assign) {
    let dmg = 0, block = 0;
    s.dice.forEach((d, i) => { if (assign[i] === 'a') dmg += d + s.power; else block += d; });
    const kills = dmg >= s.monster.hp;
    const taken = kills ? 0 : Math.max(0, s.monster.intent - block);
    return { dmg, block, kills, taken };
  }

  function act(s, assign) {
    const r = preview(s, assign);
    s.turns++; s.floorTurns++;
    s.monster.hp = Math.max(0, s.monster.hp - r.dmg);
    if (r.kills) {
      if (s.floor === s.P.floors) s.phase = 'won';
      else s.phase = 'reward';
      return r;
    }
    s.hp -= r.taken;
    if (s.hp <= 0) { s.hp = 0; s.phase = 'lost'; return r; }
    nextIntent(s);
    roll(s);
    return r;
  }

  function rewards(s) {
    const P = s.P;
    return [
      { id: 'heal', label: '체력 회복 +' + P.restHeal },
      { id: 'vit', label: '최대 체력 +' + P.vitGain },
      { id: 'power', label: '공격 주사위 +1' },
    ];
  }

  function takeReward(s, id) {
    const P = s.P;
    if (id === 'heal') s.hp = Math.min(s.maxHp, s.hp + P.restHeal);
    else if (id === 'vit') { s.maxHp += P.vitGain; s.hp += P.vitGain; }
    else if (id === 'power') s.power += 1;
    s.floor++;
    spawn(s);
    roll(s);
  }

  return { makeRng, paramsFrom, newRun, preview, act, rewards, takeReward };
});
