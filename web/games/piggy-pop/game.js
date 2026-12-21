// 배불뚝 저금통 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.PiggyPopLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el); return el;
  };
  // balance.json 과 같은 수치 (브라우저에선 파일을 못 읽으니 여기 복사 — 바꾸면 balance.json 도 같이)
  const BAL = {
    params: { rateMin: 2, rateMax: 4.5, limitMin: 22, limitMax: 40, boostSec: 5, crackMult: 0.8 },
    fixed: { duration: 90, pigCount: 5, startCoins: 3, boostMult: 2, respawnSmash: 0.6, respawnBurst: 1.4, limitFloor: 10,
             curveBase: 0.4, curveGain: 2.2,
             fairAt: 30, fairSec: 10, fairMult: 1.5, goldAt: 45, goldAt2: 75, goldRate: 3, goldLimit: 0.6, goldValue: 2, tripleBonus: 15, excitedBonus: 0.2 },
  };
  const P = Object.assign({}, BAL.params, BAL.fixed);
  const SCALE = 46;           // 통 눈금: 이 동전 수가 튜브 맨 위
  const TUBE_Y = 24, TUBE_H = 290, SLOT = 80, VH = 380;   // 0.4: 튜브·판을 키워 아래 빈 띠를 줄임
  const FLOOR_Y = TUBE_Y + TUBE_H + 10, PIG_Y = FLOOR_Y + 24, LBL_Y = FLOOR_Y + 4;
  let warned = false, warned2 = false, bigTimer = 0, finger = null, fingerI = 2, s, daily = false, last = 0, running = false, tagTimer = 0, first = true, slots = [], shownStreak = 0;

  const best = () => J.load(daily ? 'dbest:' + todayStr() : 'best', 0);
  function tag(text, ms) {
    $('tag').textContent = text; clearTimeout(tagTimer);
    if (ms) tagTimer = setTimeout(() => { if ($('tag').textContent === text) $('tag').textContent = ''; }, ms);
  }
  function syncMute() { const m = localStorage.getItem('kit:muted') === '1'; $('mute').textContent = T('mute', m); }
  $('mute').onclick = () => { J.mute(); syncMute(); };
  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = [T('rule1'), T('rule2'), T('rule3')].map((x) => `<div>${x}</div>`).join('');
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('copyBtn').textContent = T('copy'); $('againBtn').textContent = T('again'); $('dAgainBtn').textContent = T('dailyAgain');
    $('rulesT').textContent = T('rulesTitle'); $('rulesB').textContent = T('rulesBody');
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('dailyBest', J.load('dbest:' + todayStr(), 0))].filter(Boolean).join(' · ');
    syncMute();
  }

  // ── 저금통 그리기 ──
  const farm = $('farm');
  const yOf = (c) => TUBE_Y + TUBE_H - Math.min(1, c / SCALE) * TUBE_H;
  function build() {
    farm.innerHTML = ''; slots = [];
    mk('image', { href: 'art/bg-coins.svg', x: 0, y: 0, width: 400, height: VH, preserveAspectRatio: 'none' }, farm);
    mk('rect', { x: 0, y: FLOOR_Y, width: 400, height: VH - FLOOR_Y, fill: '#3a2f5e' }, farm);
    for (let i = 0; i < P.pigCount; i++) {
      const cx = SLOT * i + SLOT / 2;
      const g = mk('g', { class: 'slot', 'data-i': i }, farm);
      mk('rect', { x: cx - 30, y: 0, width: 60, height: VH, fill: 'transparent' }, g);
      mk('rect', { class: 'tube', x: cx - 24, y: TUBE_Y, width: 48, height: TUBE_H, rx: 8 }, g);
      const fill = mk('rect', { x: cx - 22, y: TUBE_Y + TUBE_H, width: 44, height: 0, rx: 6, fill: '#ffd166' }, g);
      const lim = mk('line', { class: 'lim', x1: cx - 30, x2: cx + 30, y1: 0, y2: 0 }, g);
      const body = mk('g', { class: 'body' }, g);
      // 저금통 그림은 art/*.svg (120×96 → 66×53 로 줄여 놓음, 중심이 통 가운데 0,0)
      const img = mk('image', { class: 'pigimg', href: 'art/pig.svg', x: cx - 33, y: -30, width: 66, height: 52.8 }, body);
      const cnt = mk('text', { class: 'cnt', x: cx, y: 9 }, body);
      const lbl = mk('text', { class: 'lbl', x: cx, y: LBL_Y }, g);
      const bst = mk('text', { class: 'bst', x: cx, y: 16 }, g);
      slots.push({ g, cx, fill, lim, body, img, src: 'art/pig.svg', cnt, lbl, bst, shown: -1 });
      g.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(i); });
    }
  }
  function addFinger() {
    finger = mk('text', { class: 'finger', x: 0, y: 0, 'font-size': 38, 'text-anchor': 'middle' }, farm);
    finger.textContent = '👆'; finger.style.pointerEvents = 'none';
    finger.style.display = J.load('seen', 0) ? 'none' : '';
    if (J.load('seen', 0)) finger = null; else J.save('seen', 1);
  }
  const slotXY = (i) => { const r = farm.getBoundingClientRect(), k = r.width / 400; return [r.left + slots[i].cx * k, r.top + (TUBE_Y + TUBE_H / 2) * k]; };

  function render(now) {
    s.pigs.forEach((pig, i) => {
      const o = slots[i], gold = pig.gold, empty = pig.respawn > 0;
      const d = L.danger(s, pig);
      o.g.classList.toggle('gold', gold);
      o.body.style.display = '';
      const by = PIG_Y;
      const sc = empty ? 0.2 : 0.8 + 0.2 * d;   // 위험할 때도 옆 통과 겹치지 않게 키움을 줄임
      const wob = d > 0.75 ? Math.sin(now / 35 + i) * (d - 0.7) * 14 : 0;
      o.body.setAttribute('transform', `translate(${wob},${by}) scale(${sc}) translate(0,0)`);
      const src = gold ? 'art/pig-gold.svg' : d > 0.8 ? 'art/pig-hot.svg' : pig.boost > 0 ? 'art/pig-boost.svg' : 'art/pig.svg';
      if (o.src !== src) { o.img.setAttribute('href', src); o.src = src; }
      o.fill.setAttribute('fill', gold ? '#ffe9a0' : pig.boost > 0 ? '#ff9f43' : '#ffd166');
      const y = empty ? TUBE_Y + TUBE_H : yOf(pig.coins);
      o.fill.setAttribute('y', y); o.fill.setAttribute('height', TUBE_Y + TUBE_H - y);
      const ly = yOf(pig.limit);
      o.lim.setAttribute('y1', ly); o.lim.setAttribute('y2', ly);
      const n = empty ? '' : String(Math.floor(pig.coins));
      if (o.shown !== n) { o.cnt.textContent = n; o.shown = n; }
      o.lbl.textContent = empty ? '' : pig.boost > 0 ? `🔥+20% ${pig.boost.toFixed(0)}초` : gold ? '황금!' : '';
      const bi = empty ? Infinity : L.burstIn(s, pig, 5);
      const bs = bi <= 5 ? T('burstIn', Math.ceil(bi)) : '';
      if (o.bstShown !== bs) { o.bst.textContent = bs; o.bstShown = bs; }
      o.bst.classList.toggle('near', bi <= 2);
    });
    if (running && !warned2 && s.goldDone && s.t >= P.goldAt2 - 5 && !s.gold2Done) { warned2 = true; big(T('goldSoon'), 2200); J.sfx('up'); }
    if (!warned && running && s.t >= P.goldAt - 5 && !s.goldDone) {
      warned = true; big(T('goldSoon'), 2200); J.sfx('up');
    }
    if (finger) {
      const show = running && s.t < 3 && s.smashes === 0;
      finger.style.display = show ? '' : 'none';
      if (show) finger.setAttribute('transform', `translate(${slots[fingerI].cx},${170 + Math.sin(now / 150) * 6})`);
    }
    const st = s.streak, hot = st > 0 && st % 3 === 2;
    $('chain').textContent = st > 0 ? (hot ? T('chainHot', st) : T('chain', st)) : '';
    $('chain').classList.toggle('hot', hot);
    if (st !== shownStreak) { shownStreak = st; if (hot) tag(T('chainHint'), 1600); }
    const fo = running && L.fairOn(s, s.t);
    $('info').textContent = fo ? T('fairChip', Math.ceil(P.fairAt + P.fairSec - s.t)) : '';
    $('score').textContent = `🪙 ${T('vault')} ${s.score}`;
    const left = Math.max(0, Math.ceil(P.duration - s.t));
    $('time').textContent = T('timeLeft', left);
    $('tfill').style.width = ((1 - s.t / P.duration) * 100) + '%';
    $('tbar').classList.toggle('low', left <= 15);
  }

  function big(text, ms) {
    const b = $('big'); b.textContent = text; b.classList.add('on'); clearTimeout(bigTimer);
    bigTimer = setTimeout(() => b.classList.remove('on'), ms);
  }
  function handleEvents() {
    for (const e of s.events.splice(0)) {
      const [x, y] = slotXY(e.i ?? 0);
      if (e.type === 'smash') {
        J.pop('+' + e.gain, x, y, e.gold ? '#ffe9a0' : '#ffd166'); J.burst(x, y, '#ffd166', e.gold ? 26 : 16);
        J.sfx('coin'); J.buzz(12); J.shake(farm);
        if (e.excited) J.pop(T('excitedPop', e.extra), x, y - 30, '#ff9f43');
        if (e.triple) { J.pop(T('triple') + ' +' + e.bonus, undefined, undefined, '#7dffb0'); J.sfx('up'); J.flash('#ffffff33'); }
      } else if (e.type === 'burst') {
        J.pop(T('burstPop', e.lost), x, y, '#ff6b6b'); if (e.missed > 0) tag(T('missedTag', e.missed), 2500); J.burst(x, y, '#ff6b6b', 22); J.sfx('hit'); J.buzz(60); J.shake(farm); J.flash('#ff4d4d44');
      } else if (e.type === 'crack') {
        J.pop(T('crackPop'), x, y, '#ffb3b3');
      } else if (e.type === 'excite') {
        J.pop(T('excitePop'), x, y, '#ff9f43');
      } else if (e.type === 'fair') {
        farm.classList.toggle('fair', e.on);
        if (e.on) { big(T('fairBig'), 2200); tag(T('fair'), 3000); J.sfx('up'); J.flash('#ffd16633'); } else tag(T('fairEnd'), 1500);
      } else if (e.type === 'gold') {
        tag(T('gold'), 3000); big(T('gold'), 2200); J.sfx('win'); J.pop(T('gold'), undefined, undefined, '#ffe9a0');
      } else if (e.type === 'end') {
        finish();
      }
    }
  }

  function onTap(i) {
    if (!running) return;
    if (finger) { J.save('seen', 1); finger = null; farm.querySelectorAll('.finger').forEach((e) => e.remove()); }
    if (L.smash(s, i)) { if (first) { first = false; tag(T('hintOrder'), 3500); } handleEvents(); }
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    L.tick(s, dt); handleEvents(); render(now);
    if (running) requestAnimationFrame(loop);
  }

  function finish() {
    running = false; render(performance.now());
    const prev = best(), sc = s.score, isNew = sc > prev;
    if (isNew) J.save(daily ? 'dbest:' + todayStr() : 'best', sc);
    $('eTitle').textContent = T('endTitle'); $('eScore').textContent = T('endScore', sc);
    $('eNew').textContent = isNew ? T('newBest') : (prev > 0 ? T('toBest', prev - sc) : '');
    $('eSum').textContent = T('sumLine', s.smashes, s.bursts, s.lost);
    $('eBig').textContent = T('bigLine', s.biggest) + ' · ' + T('leftLine', s.left) + '\n' + T('missLine', s.missedTotal) + '\n' + T('tipHead') + T(L.nextTip(s));
    J.sfx(isNew ? 'win' : 'lose');
    $('endOv').hidden = false; fillTexts();
  }

  function begin(isDaily) {
    daily = isDaily;
    const seed = isDaily ? seedOf('piggy:' + todayStr()) : (Math.random() * 4294967296) >>> 0;
    s = L.newGame(P, seed); warned = false; warned2 = false; farm.classList.remove('fair'); $('big').classList.remove('on'); build(); addFinger();
    $('startOv').hidden = true; $('endOv').hidden = true;
    tag(T('hint'), 4000); $('info').textContent = '';
    running = true; last = performance.now(); render(last); requestAnimationFrame(loop); J.sfx('tap');
  }
  $('copyBtn').onclick = () => {
    const txt = T('copyLine', s.score, s.smashes, s.tripleCount, daily ? todayStr() : '');
    const ok = () => { $('copyBtn').textContent = T('copied'); setTimeout(() => { $('copyBtn').textContent = T('copy'); }, 1500); };
    try { navigator.clipboard.writeText(txt).then(ok, ok); } catch (e) { ok(); }
  };
  $('goBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true);
  $('againBtn').onclick = () => begin(false);
  $('dAgainBtn').onclick = () => begin(true);
  fillTexts();
  finger = null; s = L.newGame(P, 1); build(); render(0);
})();
