// 녹는 빙수 수레 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.ShavedIceLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  let s = null, P = null, weather = 'sunny', last = 0, raf = 0, running = false;
  let goldSeen = 0;
  let best = (J.load('best', { n: 0 }) || {}).n || 0;

  // 카드 그림: art/icon-<id>.svg (파일로 그린 아이콘)
  // 한 단계 위 카드(⬆)는 금빛 테두리 + 작은 ⬆ 표시로 한눈에 구분
  function icon(id, up) {
    return `<span class="ic${up ? ' up' : ''}"><img src="art/icon-${id}.svg" width="46" height="46" alt="">${up ? '<b>⬆</b>' : ''}</span>`;
  }

  // 장면 그리기 (판 밖에서도 보이도록 s 가 없으면 얼음이 가득한 빈 수레를 그린다)
  const bubbles = [];
  const QSTEP = 36; // 줄 손님 간격 (그림 34폭 + 여백, 탭 위치 계산과 같은 값)
  function drawScene() {
    const live = !!s;
    const heat = live ? L.heat(s) : 1;
    const hot = live ? Math.min(1, (heat - 1) / Math.max(0.01, P.heatGrowth)) : 0;
    const low = live && L.lowIce(s) && Math.floor(performance.now() / 280) % 2 === 0;
    const ice = live ? s.ice : 150, owned = live ? s.owned : {}, queue = live ? s.queue : [];
    const melt = live ? L.mods(s).melt : 1;
    const own = (id) => (owned[id] || 0) > 0;
    const sky = hot < 0.5 ? '#79c8f0' : hot < 0.8 ? '#f6b26b' : '#ef6f5b';
    const ratio = Math.min(1, ice / 150);
    const k = ice > 0 ? 0.22 + 0.78 * Math.sqrt(ratio) : 0;
    const iw = 130 * k, ih = 105 * k, ix = 180, by = 168;
    const sunR = 20 + 14 * hot, sunC = hot < 0.5 ? '#ffe066' : hot < 0.8 ? '#ff9f43' : '#ff4d3d';
    let q = '';
    queue.forEach((c, i) => {
      const x = 40 + i * QSTEP, angry = c.wait > P.patience * 0.6;
      const gl = c.gold ? `<circle cy="-8" r="${21 + (Math.floor(performance.now() / 200) % 2)}" fill="#ffd166" opacity=".55"/><text x="0" y="-36" font-size="14" font-weight="900" text-anchor="middle" fill="#fff" stroke="#a66a00" stroke-width="3" paint-order="stroke">✨${Math.ceil(c.left)}</text>` : '';
      q += `<g transform="translate(${x},${208})"><ellipse cy="14" rx="14" ry="3.5" fill="#0002"/>${gl}<image href="art/${c.gold ? 'customer-gold' : c.vip ? 'customer-vip' : 'customer'}.svg" x="-17" y="-30" width="34" height="44"/>${angry ? '<circle cx="15" cy="-26" r="5.5" fill="#ff5555"/><text x="15" y="-22.5" font-size="9" font-weight="900" text-anchor="middle" fill="#fff">!</text>' : ''}</g>`;
    });
    const nowMs = performance.now();
    for (let b = bubbles.length - 1; b >= 0; b--) if (bubbles[b].until < nowMs) bubbles.splice(b, 1);
    for (const b of bubbles) {
      // 말풍선은 줄 위(손님 머리 위)에 띄워 글자를 12 이상으로 — 휴대폰에서 읽히도록
      const bx = 40 + b.i * QSTEP, col = b.vip ? '#d62828' : b.gold ? '#ffd166' : '#fff';
      q += `<g transform="translate(${bx},152)"><rect x="-40" y="-12" width="80" height="24" rx="12" fill="${col}" stroke="${b.vip ? '#7a0000' : '#999'}" stroke-width="1.5"/><path d="M-4 12 L0 17 L4 12 Z" fill="${col}"/><text y="5" font-size="14" font-weight="900" text-anchor="middle" fill="${b.vip ? '#fff' : '#333'}">${b.gold ? T('missedGold') : T('missed')}</text></g>`;
    }
    const awning = melt < 0.99 && own('shade') ? `<path d="M${ix - 100} 96 Q${ix} 40 ${ix + 100} 96 Z" fill="#ff6b6b"/><path d="M${ix - 70} 90 Q${ix} 55 ${ix + 70} 90" stroke="#fff8" stroke-width="5" fill="none"/>` : '';
    const rain = weather === 'rain' ? Array.from({ length: 14 }, (_, i) => `<line x1="${i * 27 + 8}" y1="0" x2="${i * 27}" y2="22" stroke="#cfe8ff" stroke-width="2"><animate attributeName="y1" values="-20;250" dur="${0.7 + (i % 4) * 0.12}s" repeatCount="indefinite"/><animate attributeName="y2" values="2;272" dur="${0.7 + (i % 4) * 0.12}s" repeatCount="indefinite"/></line>`).join('') : '';
    const drips = ice > 0 ? [0, 1, 2].map((i) => `<circle cx="${ix - iw / 3 + i * iw / 3}" cy="${by - 4}" r="3" fill="#bdf0ff"><animate attributeName="cy" values="${by - 14};${by + 4}" dur="${(1.3 - 0.3 * hot) + i * 0.2}s" repeatCount="indefinite"/><animate attributeName="opacity" values="1;0" dur="${(1.3 - 0.3 * hot) + i * 0.2}s" repeatCount="indefinite"/></circle>`).join('') : '';
    $('scene').innerHTML = `
      <rect width="360" height="250" fill="${sky}"/>
      <circle cx="310" cy="${44}" r="${sunR + 10}" fill="${sunC}" opacity=".25"/><circle cx="310" cy="44" r="${sunR}" fill="${sunC}"/>
      <image href="art/deco-beach.svg" x="0" y="170" width="360" height="80" preserveAspectRatio="none"/>
      <rect x="${ix - 110}" y="${by}" width="220" height="14" rx="5" fill="#8d6e63"/><rect x="${ix - 100}" y="${by + 14}" width="8" height="36" fill="#6d4c41"/><rect x="${ix + 92}" y="${by + 14}" width="8" height="36" fill="#6d4c41"/>
      ${awning}
      <ellipse cx="${ix}" cy="${by}" rx="${40 + 60 * k}" ry="6" fill="#8fe3ff55"/>
      <g class="ice"><polygon points="${ix - iw / 2},${by} ${ix - iw / 2 + iw * 0.1},${by - ih * 0.8} ${ix - iw * 0.1},${by - ih} ${ix + iw * 0.25},${by - ih * 0.92} ${ix + iw / 2},${by - ih * 0.3} ${ix + iw / 2},${by}" fill="${low ? '#ff8a8a' : '#bdf0ff'}" stroke="${low ? '#ff3b3b' : '#e6faff'}" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="${ix - iw * 0.3},${by - ih * 0.15} ${ix - iw * 0.2},${by - ih * 0.7} ${ix - iw * 0.05},${by - ih * 0.8}" fill="#fff7"/></g>
      ${drips}
      ${live && s.ice <= 0 ? '<text x="180" y="130" font-size="22" font-weight="900" text-anchor="middle" fill="#fff">💧</text>' : ''}
      ${own('sign') ? '<rect x="266" y="120" width="6" height="52" fill="#6d4c41"/><rect x="246" y="100" width="46" height="26" rx="5" fill="#ffd166"/><text x="269" y="119" font-size="16" text-anchor="middle">★</text>' : ''}
      ${own('cooler') ? '<rect x="260" y="150" width="36" height="20" rx="3" fill="#5aa9ff"/><rect x="260" y="146" width="36" height="7" rx="3" fill="#e6faff"/>' : ''}
      ${q}${rain}`;
  }

  function render() {
    $('money').textContent = s.money + '원';
    $('time').textContent = T('timeLeft', P.duration - s.t);
    $('day').style.width = (100 * s.t / P.duration) + '%';
    const m = L.mods(s);
    $('iceNum').textContent = Math.floor(s.ice);
    $('iceBar').style.width = Math.min(100, 100 * s.ice / m.cap) + '%';
    $('meltNum').textContent = T('meltInfo', L.meltRate(s));
    const out = s.ice < L.bowlIce(s);
    $('iceBar').style.background = L.lowIce(s) ? 'linear-gradient(90deg,#ff5e5b,#ffb3a8)' : '';
    $('warn').textContent = out ? `${T('empty')} ${T('restock', s.restock)} ${T('queueHeld')}` : L.lowIce(s) ? T('lowIce') : (s.queue.length ? '' : T('streetNote'));
    $('tapBtn').disabled = out;
    $('tapBtn').textContent = out ? T('tapEmpty') : T('tap');
    if (L.skipActive(s) && !out && !L.lowIce(s)) $('warn').textContent = T('skipChip', s.skipUntil - s.t);
    $('combo').textContent = s.combo >= 1 || s.comboBroke ? (s.combo ? T('comboNow', s.combo, s.comboReady) : T('comboBreak')) : ''; $('combo').className = 'combo' + (s.comboReady ? ' hot' : '');
    $('hint').textContent = s.bowls === 0 && s.t < 12 && s.phase === 'play' ? T('firstTap') : (s.bowls < 12 && s.queue.some((c) => c.vip) ? T('pickHint') : '');
    const own = Object.entries(s.owned).map(([id, n]) => `<span${n >= 2 ? ' class="up"' : ''}>${n >= 2 ? T('up')[id] + '⬆' : T('cards')[id][0]}${n >= 2 ? ' ×' + n : ''} · ${L.effectNum(s, id)}</span>`).join('');
    $('cart').innerHTML = own ? `${T('upgrades')}: ${own}` : '';
    if (s.goldSpawned > goldSeen) { goldSeen = s.goldSpawned; toast(T('goldCome')); J.sfx('up'); }
    for (const g of (s.gone || []).splice(0)) bubbles.push({ ...g, until: performance.now() + 1500 });
    drawScene();
  }

  function toast(text) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1650);
  }

  const today = () => new Date().toISOString().slice(0, 10);
  const todayBest = () => { const d = J.load('daily', {}) || {}; return d.date === today() ? d.n || 0 : 0; };
  function showOrders() {
    const od = L.dailyOrders(today()), sv = J.load('orders', {}) || {}, dn = sv.date === today() ? sv.done || [] : [];
    $('stOrders').innerHTML = '<b>' + T('ordersTitle') + '</b>' + od.map((o, i) => `<div class="${dn[i] ? 'ok' : ''}">${dn[i] ? '✅' : '⬜'} ${T('orderLine', o)}</div>`).join('');
  }
  // 장면을 눌렀을 때 줄의 몇 번째 손님인지 (없으면 맨 앞)
  function pickAt(e) {
    if (!e || !e.clientX || !s) return undefined;
    const rc = $('scene').getBoundingClientRect();
    const x = (e.clientX - rc.left) * 360 / rc.width, y = (e.clientY - rc.top) * 250 / rc.height;
    if (y < 180) return undefined;
    let bi, bd = 1e9;
    s.queue.forEach((c, i) => { const d = Math.abs(x - (40 + i * QSTEP)); if (d < bd) { bd = d; bi = i; } });
    return bd <= 17 ? bi : undefined;
  }
  function doTap(e, idx) {
    if (!s || s.phase !== 'play') return;
    const r = L.tap(s, idx);
    const rc = $('scene').getBoundingClientRect();
    const x = e && e.clientX ? e.clientX : rc.left + rc.width / 2, y = e && e.clientY ? e.clientY : rc.top + rc.height * 0.45;
    if (!r.ok) { J.sfx('error'); return; }
    const sc = $('scene'); sc.classList.remove('hit'); void sc.getBoundingClientRect(); sc.classList.add('hit'); setTimeout(() => sc.classList.remove('hit'), 90);
    J.pop('+' + r.gain, x, y - 20, r.vip || r.gold ? '#ffd166' : r.street ? '#bfe' : '#fff');
    J.burst(x, y, '#e6faff', r.vip ? 14 : 6);
    J.sfx(r.vip || r.gold ? 'coin' : 'tap');
    if (r.bonus) { toast(T('comboHit', r.gain)); J.sfx('win'); J.burst(x, y, '#ff8a3d', 18); }
    if (r.gold) { toast(T('goldHit', r.gain)); J.sfx('win'); J.burst(x, y, '#ffd166', 24); }
    else if (r.vip) toast(T('vip') + '! +' + r.gain);
    render();
  }
  $('scene').addEventListener('pointerdown', (e) => doTap(e, pickAt(e)));
  $('tapBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); doTap(e); });

  function openShop() {
    $('shopTitle').textContent = T('shopTitle', s.shopNo);
    $('shopSub').textContent = s.shopNo === 1 ? T('shopFirst') : T('shopSub');
    $('shopMoney').textContent = T('money') + ' ' + s.money + '원';
    const box = $('shopCards'); box.innerHTML = '';
    s.offer.forEach((id) => {
      const cost = L.costOf(s, id), ok = cost <= s.money;
      const b = document.createElement('button'); b.disabled = !ok;
      const n = s.owned[id] || 0;
      b.className = 'sc' + (n >= 2 ? ' up' : '');
      const nm = n >= 2 ? T('up')[id] + ' ⬆' : T('cards')[id][0];
      const mate = L.SYNERGY.map(([a, c]) => (id === a ? c : id === c ? a : null)).find((o) => o && s.owned[o] && !n);
      const synHint = mate ? `<div class="ds" style="color:#ffd166">${T('synHint', T('cards')[id][0], T('cards')[mate][0])}</div>` : '';
      const extra = n === 1 ? ' · ' + T('upNext') : n >= 2 ? ' · ' + T('upDesc') : '';
      b.innerHTML = `${icon(id, n >= 2)}<div><div class="nm">${nm}</div><div class="ds">${T('cards')[id][1]}${n ? ' · ' + T('owned', n) : ''}${extra}</div>${synHint}</div><div class="pr">${ok ? T('cost', cost) : T('poor')}</div>`;
      b.onclick = () => {
        const r = L.choose(s, id);
        if (!r.ok) { J.sfx('error'); return; }
        J.sfx('up'); if (r.up) toast(T('upDone', T('up')[id])); closeShop(r.synergy);
      };
      box.appendChild(b);
    });
    $('skipBtn').textContent = T('skip');
    $('shopOv').hidden = false;
  }
  function closeShop(syn) {
    $('shopOv').hidden = true;
    if (syn) { toast(T('syn')[syn]); J.sfx('win'); }
    last = performance.now();
    render();
  }
  $('skipBtn').onclick = () => { L.choose(s, null); closeShop(); toast(T('skipOn')); };

  function finish() {
    running = false;
    const isBest = s.money > best;
    const gap = best - s.money;
    const tb = todayBest(), isToday = s.money > tb;
    if (isToday) J.save('daily', { date: today(), n: s.money });
    if (isBest) { best = s.money; J.save('best', { n: best }); J.sfx('win'); J.burst(null, null, '#ffd166', 40); } else J.sfx('lose');
    $('endTitle').textContent = T('endTitle');
    $('endText').textContent = T('endText', s.money, s.bowls);
    $('endNew').textContent = (isBest ? T('newBest') : T('yesterday', gap)) + ' · ' + T('endToday', Math.max(tb, s.money));
    $('endMelt').textContent = T('endMelt', Math.round(s.melted)) + ' · ' + T('endMissed', s.lost, s.vipServed) + ' · ' + T('endGold', s.goldHit, s.goldSpawned) + '\n' + T('endBig', s.biggest, s.missLoss);
    const od = L.dailyOrders(today()), dn = L.ordersDone(s, od), sv = J.load('orders', {}) || {};
    const prev = sv.date === today() ? sv.done || [] : [];
    J.save('orders', { date: today(), done: dn.map((d, i) => d || !!prev[i]) });
    $('endMelt').textContent += '\n' + T('endCombo', s.comboBest, s.comboHits) + '\n' + T('ordersTitle') + ': ' + od.map((o, i) => (dn[i] ? '✅ ' : '⬜ ') + T('orderLine', o)).join(' · ');
    $('copyBtn').textContent = T('copy'); $('again').textContent = T('again');
    $('card').innerHTML = cardSvg();
    showOrders();
    $('end').hidden = false;
  }
  function cardSvg() {
    const syn = s.log.length ? T('syn')[s.log[s.log.length - 1]].replace(/^💡 시너지! /, '') : T('noSyn');
    const esc = (x) => String(x).replace(/[<&>]/g, '');
    return `<svg id="cardSvg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="100%"><rect width="320" height="200" rx="16" fill="${s.weather.id === 'heat' ? '#ef6f5b' : s.weather.id === 'rain' ? '#6d8fb3' : '#79c8f0'}"/><rect y="150" width="320" height="50" fill="#f3d9a0"/><circle cx="270" cy="40" r="22" fill="#ffe066"/><polygon points="40,150 50,100 75,90 100,110 110,150" fill="#bdf0ff" stroke="#e6faff" stroke-width="3"/><text x="16" y="30" font-size="16" font-weight="900" fill="#fff" font-family="sans-serif">${esc(T('title'))}</text><text x="130" y="90" font-size="34" font-weight="900" fill="#fff" font-family="sans-serif">${s.money}원</text><text x="130" y="116" font-size="14" fill="#fff" font-family="sans-serif">${esc(T('weatherShort')[s.weather.id])} · ${s.bowls}그릇</text><text x="16" y="178" font-size="12" font-weight="800" fill="#5a3b1a" font-family="sans-serif">💡 ${esc(syn)}</text></svg>`;
  }
  $('copyBtn').onclick = () => {
    const txt = T('share', s.money);
    const done = () => { $('copyBtn').textContent = T('copied'); };
    const fallback = () => { try { navigator.clipboard.writeText(txt); } catch (e) { /* 복사 실패는 조용히 */ } done(); };
    try {
      const svg = new XMLSerializer().serializeToString($('cardSvg'));
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = 640; c.height = 400;
        c.getContext('2d').drawImage(img, 0, 0, 640, 400);
        c.toBlob((b) => {
          const f = b && new File([b], 'shaved-ice.png', { type: 'image/png' });
          if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], text: txt }).then(done, fallback);
          else fallback();
        });
      };
      img.onerror = fallback;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    } catch (e) { fallback(); }
  };

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (s.phase === 'play') {
      L.tick(s, dt);
      if (s.phase === 'shop') { J.sfx('whoosh'); openShop(); }
      else if (s.phase === 'done') { render(); finish(); return; }
    }
    render();
    raf = requestAnimationFrame(loop);
  }

  async function begin() {
    if (!P) {
      const res = await fetch('balance.json', { cache: 'no-store' });
      P = L.paramsFrom(await res.json());
    }
    weather = L.weatherOfDate(today());
    s = L.newRun(P, L.seedOfDate(today()), weather); goldSeen = 0;
    $('startOv').hidden = true; $('end').hidden = true; $('shopOv').hidden = true;
    running = true; last = performance.now();
    J.sfx('tap'); render();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
  }

  function setMute() { $('mute').textContent = T('mute', localStorage.getItem('kit:muted') === '1'); }
  $('mute').onclick = () => { $('mute').textContent = T('mute', J.mute()); };

  // 글자 채우기
  $('title').textContent = T('title');
  $('lMoney').textContent = T('money'); $('lTime').textContent = ' ';
  $('lIce').textContent = T('ice'); $('lMelt').textContent = T('melt');
  $('hint').textContent = '';
  $('rulesTitle').textContent = T('rulesTitle');
  $('rules').innerHTML = T('rules').map((r) => `<p>${r}</p>`).join('');
  $('stTitle').textContent = T('title'); $('stTag').textContent = T('tagline');
  $('startBtn').textContent = T('start'); $('again').onclick = begin; $('startBtn').onclick = begin;
  $('heroArt').outerHTML = '<img id="heroArt" src="art/vendor.svg" width="120" height="100" alt="" style="display:block;margin:0 auto">';
  setMute();
  best = (J.load('best', { n: 0 }) || {}).n || 0;
  $('stBest').textContent = T('best', best);
  weather = L.weatherOfDate(today());
  $('stToday').textContent = T('todayBest', todayBest());
  $('stWeather').textContent = T('weather')[weather];
  showOrders();
  drawScene();
  fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); }).catch(() => {});
})();
