// 녹는 빙수 수레 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.ShavedIceLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  let s = null, P = null, weather = 'sunny', last = 0, raf = 0, running = false;
  let best = (J.load('best', { n: 0 }) || {}).n || 0;

  // 카드 그림: art/icon-<id>.svg (파일로 그린 아이콘)
  function icon(id) {
    return `<img src="art/icon-${id}.svg" width="46" height="46" alt="">`;
  }

  // 장면 그리기 (판 밖에서도 보이도록 s 가 없으면 얼음이 가득한 빈 수레를 그린다)
  function drawScene() {
    const live = !!s;
    const heat = live ? L.heat(s) : 1;
    const hot = live ? Math.min(1, (heat - 1) / Math.max(0.01, P.heatGrowth)) : 0;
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
      const x = 40 + i * 30, angry = c.wait > P.patience * 0.6;
      q += `<g transform="translate(${x},${208})"><ellipse cy="14" rx="11" ry="3" fill="#0002"/><image href="art/${c.vip ? 'customer-vip' : 'customer'}.svg" x="-14" y="-22" width="28" height="36"/>${angry ? '<circle cx="12" cy="-18" r="4" fill="#ff5555"/><text x="12" y="-16" font-size="6" font-weight="900" text-anchor="middle" fill="#fff">!</text>' : ''}</g>`;
    });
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
      <g class="ice"><polygon points="${ix - iw / 2},${by} ${ix - iw / 2 + iw * 0.1},${by - ih * 0.8} ${ix - iw * 0.1},${by - ih} ${ix + iw * 0.25},${by - ih * 0.92} ${ix + iw / 2},${by - ih * 0.3} ${ix + iw / 2},${by}" fill="#bdf0ff" stroke="#e6faff" stroke-width="3" stroke-linejoin="round"/>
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
    $('warn').textContent = out ? `${T('empty')} ${T('restock', s.restock)}` : (s.queue.length ? '' : T('streetNote'));
    $('tapBtn').disabled = out;
    $('tapBtn').textContent = out ? T('tapEmpty') : T('tap');
    $('hint').textContent = s.bowls === 0 && s.t < 12 && s.phase === 'play' ? T('firstTap') : '';
    const own = Object.entries(s.owned).map(([id, n]) => `<span>${T('cards')[id][0]}${n > 1 ? ' ×' + n : ''}</span>`).join('');
    $('cart').innerHTML = own ? `${T('upgrades')}: ${own}` : '';
    drawScene();
  }

  function toast(text) {
    const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
    document.body.appendChild(el); setTimeout(() => el.remove(), 1650);
  }

  function doTap(e) {
    if (!s || s.phase !== 'play') return;
    const r = L.tap(s);
    const rc = $('scene').getBoundingClientRect();
    const x = e && e.clientX ? e.clientX : rc.left + rc.width / 2, y = e && e.clientY ? e.clientY : rc.top + rc.height * 0.45;
    if (!r.ok) { J.sfx('error'); return; }
    const sc = $('scene'); sc.classList.remove('hit'); void sc.getBoundingClientRect(); sc.classList.add('hit'); setTimeout(() => sc.classList.remove('hit'), 90);
    J.pop('+' + r.gain, x, y - 20, r.vip ? '#ffd166' : r.street ? '#bfe' : '#fff');
    J.burst(x, y, '#e6faff', r.vip ? 14 : 6);
    J.sfx(r.vip ? 'coin' : 'tap');
    if (r.vip) toast(T('vip') + '! +' + r.gain);
    render();
  }
  $('scene').addEventListener('pointerdown', doTap);
  $('tapBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); doTap(e); });

  function openShop() {
    $('shopTitle').textContent = T('shopTitle', s.shopNo);
    $('shopSub').textContent = T('shopSub');
    $('shopMoney').textContent = T('money') + ' ' + s.money + '원';
    const box = $('shopCards'); box.innerHTML = '';
    s.offer.forEach((id) => {
      const cost = L.costOf(s, id), ok = cost <= s.money;
      const b = document.createElement('button'); b.className = 'sc'; b.disabled = !ok;
      const n = s.owned[id] || 0;
      b.innerHTML = `${icon(id)}<div><div class="nm">${T('cards')[id][0]}</div><div class="ds">${T('cards')[id][1]}${n ? ' · ' + T('owned', n) : ''}</div></div><div class="pr">${ok ? T('cost', cost) : T('poor')}</div>`;
      b.onclick = () => {
        const r = L.choose(s, id);
        if (!r.ok) { J.sfx('error'); return; }
        J.sfx('up'); closeShop(r.synergy);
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
  $('skipBtn').onclick = () => { L.choose(s, null); closeShop(); };

  function finish() {
    running = false;
    const isBest = s.money > best;
    const gap = best - s.money;
    if (isBest) { best = s.money; J.save('best', { n: best }); J.sfx('win'); J.burst(null, null, '#ffd166', 40); } else J.sfx('lose');
    $('endTitle').textContent = T('endTitle');
    $('endText').textContent = T('endText', s.money, s.bowls);
    $('endNew').textContent = isBest ? T('newBest') : T('yesterday', gap);
    $('endMelt').textContent = T('endMelt', Math.round(s.melted));
    $('copyBtn').textContent = T('copy'); $('again').textContent = T('again');
    $('end').hidden = false;
  }
  $('copyBtn').onclick = () => {
    const txt = T('share', s.money);
    try { navigator.clipboard.writeText(txt); } catch (e) { /* 복사 실패는 조용히 */ }
    $('copyBtn').textContent = T('copied');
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
    const today = new Date().toISOString().slice(0, 10);
    weather = L.weatherOfDate(today);
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0, weather);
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
  weather = L.weatherOfDate(new Date().toISOString().slice(0, 10));
  $('stWeather').textContent = T('weather')[weather];
  drawScene();
  fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); }).catch(() => {});
})();
