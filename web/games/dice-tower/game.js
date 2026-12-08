// 주사위 탑 — 화면. 규칙은 logic.js, 수치는 balance.json (봇이 자동 조절)
(function () {
  'use strict';
  const L = window.DiceTowerLogic;
  const $ = (id) => document.getElementById(id);
  let s, assign = [];
  const COLORS = ['#7bd389', '#9a8c98', '#c9a227', '#e07a5f', '#8ecae6', '#6a994e', '#f4d35e', '#b5838d', '#5e548e'];

  // 몬스터 그림: 층 번호로 모양·색을 정하는 코드 그림 (외부 그림 없음)
  function monsterSvg(m) {
    const c = m.boss ? '#ff5d8f' : COLORS[(m.kind - 1) % COLORS.length];
    const k = m.kind;
    const spikes = k % 3 === 0 || m.boss
      ? Array.from({ length: m.boss ? 7 : 5 }, (_, i) => {
          const x = 30 + i * (90 / (m.boss ? 6 : 4));
          return `<polygon points="${x - 7},48 ${x},${m.boss ? 14 : 26} ${x + 7},48" fill="${c}"/>`;
        }).join('') : '';
    const ears = k % 3 === 1 ? `<ellipse cx="45" cy="42" rx="10" ry="18" fill="${c}"/><ellipse cx="105" cy="42" rx="10" ry="18" fill="${c}"/>` : '';
    const eyes = k % 2 ? `<circle cx="60" cy="78" r="10" fill="#fff"/><circle cx="90" cy="78" r="10" fill="#fff"/><circle cx="62" cy="80" r="5" fill="#1b1530"/><circle cx="92" cy="80" r="5" fill="#1b1530"/>`
                       : `<circle cx="75" cy="76" r="15" fill="#fff"/><circle cx="77" cy="78" r="7" fill="#1b1530"/>`;
    const crown = m.boss ? `<polygon points="52,30 62,8 75,26 88,8 98,30" fill="#ffd166"/>` : '';
    return `<svg viewBox="0 0 150 130" aria-hidden="true">${ears}${spikes}
      <ellipse cx="75" cy="122" rx="48" ry="6" fill="#0004"/>
      <path d="M25 118 Q20 45 75 42 Q130 45 125 118 Z" fill="${c}"/>${crown}${eyes}
      <path d="M62 100 Q75 ${k % 2 ? 92 : 108} 88 100" stroke="#1b1530" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
  }

  // 효과음: WebAudio로 즉석 합성
  let ac;
  function beep(freq, dur = 0.08, type = 'square', vol = 0.05) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq; g.gain.value = vol;
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* 소리 없이 진행 */ }
  }

  function pop(text, color) {
    const el = document.createElement('div');
    el.className = 'pop'; el.textContent = text; el.style.color = color;
    $('monsterCard').appendChild(el);
    setTimeout(() => el.remove(), 800);
  }
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }

  function defaultAssign() {
    // 시작 배치: 다 공격 (사람이 바꿈)
    assign = s.dice.map(() => 'a');
  }

  function render(rolled) {
    const m = s.monster;
    $('floor').textContent = `${s.floor} / ${s.P.floors}층`;
    $('monsterArt').innerHTML = monsterSvg(m);
    $('mName').textContent = m.name + (m.boss ? ' 👑' : '');
    $('mHp').style.width = (100 * m.hp / m.maxHp) + '%';
    $('mHpText').textContent = `${m.hp} / ${m.maxHp}`;
    $('intent').textContent = `다음 공격 ⚔ ${m.intent}`;
    $('hp').style.width = (100 * s.hp / s.maxHp) + '%';
    $('hpText').textContent = `${s.hp} / ${s.maxHp}`;
    $('power').textContent = '+' + s.power;

    $('play').classList.toggle('hidden', s.phase !== 'assign');
    $('reward').classList.toggle('hidden', s.phase !== 'reward');
    $('end').classList.toggle('hidden', s.phase !== 'won' && s.phase !== 'lost');

    if (s.phase === 'assign') {
      const box = $('dice'); box.innerHTML = '';
      s.dice.forEach((d, i) => {
        const b = document.createElement('button');
        b.className = 'die ' + assign[i] + (rolled ? ' rolling' : '');
        b.innerHTML = `${d + (assign[i] === 'a' ? s.power : 0)}<small>${assign[i] === 'a' ? '⚔ 공격' : '🛡 방어'}</small>`;
        b.onclick = () => { assign[i] = assign[i] === 'a' ? 'd' : 'a'; beep(520, 0.04); render(); };
        box.appendChild(b);
      });
      const r = L.preview(s, assign);
      $('preview').innerHTML = r.kills
        ? `<span class="a">⚔ ${r.dmg}</span> → 쓰러뜨릴 수 있어요!`
        : `<span class="a">⚔ ${r.dmg}</span> 피해 · <span class="d">🛡 ${r.block}</span> 막기 → 나는 ${r.taken} 받음`;
    }
    if (s.phase === 'reward') {
      const box = $('choices'); box.innerHTML = '';
      L.rewards(s).forEach((rw) => {
        const b = document.createElement('button');
        b.className = 'choice'; b.textContent = rw.label;
        b.onclick = () => { L.takeReward(s, rw.id); beep(880, 0.12, 'triangle'); defaultAssign(); render(true); };
        box.appendChild(b);
      });
    }
    if (s.phase === 'won' || s.phase === 'lost') {
      $('endTitle').textContent = s.phase === 'won' ? '🏆 탑 정복!' : '💀 쓰러졌어요';
      $('endText').textContent = s.phase === 'won'
        ? `${s.turns}턴 만에 탑지기를 쓰러뜨렸어요.`
        : `${s.floor}층 ${s.monster.name}에게 졌어요. (${s.turns}턴)`;
    }
  }

  $('go').onclick = () => {
    const hpBefore = s.hp;
    const r = L.act(s, assign);
    if (r.dmg) { pop('-' + r.dmg, '#ff6b6b'); shake($('monsterArt')); beep(180, 0.1); }
    if (s.hp < hpBefore) { setTimeout(() => { shake(document.querySelector('.me')); beep(90, 0.15, 'sawtooth'); }, 180); }
    if (r.kills) beep(660, 0.2, 'triangle');
    defaultAssign();
    setTimeout(() => render(true), r.kills ? 350 : 0);
  };

  async function start() {
    let P = start.P;
    if (!P) {
      const res = await fetch('balance.json', { cache: 'no-store' });
      P = start.P = L.paramsFrom(await res.json());
    }
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0);
    defaultAssign();
    render(true);
  }
  $('again').onclick = start;

  // 🤖 봇 플레이 다시보기 (?bot): 밸런스 봇과 같은 판단으로 진짜 버튼을 누름
  let botNote = '';
  window.GameBot = {
    next() {
      const B = window.DiceTowerSim;
      if (!s || !B) return 'wait';
      if (s.phase === 'assign') {
        const want = B.choose(s);
        const dice = document.querySelectorAll('#dice .die');
        for (let i = 0; i < want.length; i++) if (assign[i] !== want[i]) { botNote = `주사위 ${s.dice[i]} → ${want[i] === 'a' ? '⚔ 공격' : '🛡 방어'}`; return dice[i]; }
        const r = L.preview(s, assign);
        botNote = r.kills ? '이번 턴에 쓰러뜨릴 수 있어서 공격!' : r.taken >= s.hp ? '어떻게 해도 위험… 최대한 버팀' : `⚔ ${r.dmg} 주고 🛡 ${r.block} 막기 → ${r.taken} 받음`;
        return $('go');
      }
      if (s.phase === 'reward') {
        const id = B.pickReward(s);
        const i = L.rewards(s).findIndex((rw) => rw.id === id);
        botNote = s.hp < s.maxHp * 0.5 ? '피가 절반 아래라 회복을 고름' : '보상 고르기';
        return document.querySelectorAll('#choices .choice')[Math.max(0, i)];
      }
      botNote = s.phase === 'won' ? `🏆 봇이 ${s.turns}턴 만에 클리어!` : `💀 봇이 ${s.floor}층에서 졌어요 (${s.turns}턴)`;
      return null;
    },
    say: () => botNote,
    restart: start,
  };
  start();
})();
