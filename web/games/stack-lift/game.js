// 쌓기 승강기 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.StackLiftLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const FC = ['#ff6b6b', '#ffb14e', '#ffd166', '#4ade80', '#5aa9ff']; // 층별 색
  const fy = (f) => 254 - (f - 1) * 54;
  let s, P, running = false, lastTs = 0, daily = false, best = J.load('best', 0), todayKey = '', fingerOn = false, noteT = 0, flashes = [], bounceT = -9, outs = [];
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };

  function person(x, y, p, r, extra) {
    const c = FC[p.to - 1];
    // 급행 손님: 흰 테두리 + 왼쪽 위 번개 뱃지 (art/express.svg)
    const badge = p.vip ? `<image href="art/express.svg" x="${x - r - 4}" y="${y - r - 2}" width="16" height="16"/>` : '';
    return `<g><circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${p.vip ? '#fff' : '#1b1530'}" stroke-width="${p.vip ? 3 : 2}"/>
      <text x="${x}" y="${y + r * 0.38}" text-anchor="middle" font-size="${r * 1.1}" font-weight="900" fill="#1b1530" font-family="sans-serif">${p.to}</text>${badge}${extra || ''}</g>`;
  }

  // 층마다 다른 음: 승강기가 층 한가운데를 지날 때 층 번호만큼 높아짐 (WebAudio 합성, 연속 내리기 땐 한 칸씩 더 위로)
  let ac = null, lastPos = 1;
  const SCALE = [262, 294, 330, 392, 440, 523, 587, 659, 784];
  function ping(i, vol) {
    try {
      if (localStorage.getItem('kit:muted') === '1') return;
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const t = ac.currentTime, o = ac.createOscillator(), gn = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(SCALE[Math.min(SCALE.length - 1, i)], t);
      gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(gn).connect(ac.destination); o.start(t); o.stop(t + 0.2);
    } catch (e) { /* 소리 없이 진행 */ }
  }
  // 다음 손님 미리 보기: 판 아래 카드 (글자 16px, 행선지 칩). 바뀔 때만 다시 그린다
  let missFx = [];
  let nextKey = '';
  function showNext() {
    const n = s.next, k = n ? n.from + '>' + n.to : '';
    if (k === nextKey) return;
    nextKey = k;
    const box = $('nextBox');
    box.hidden = !n;
    if (n) box.innerHTML = `<span>${T('nextLab', n.from)}</span><span class="chip" style="background:${FC[n.to - 1]}">${n.to}</span>`;
  }
  function floorSound() {
    const pos = L.posNow(s), a = Math.round(lastPos), b = Math.round(pos);
    if (running && a !== b && s.holdLeft <= 0) ping(Math.max(a, b) - 1, 0.035);
    lastPos = pos;
  }

  function draw() {
    const pos = L.posNow(s), near = Math.round(pos), ready = Math.abs(pos - near) <= P.tolerance && s.cool <= 0;
    // 배경: 밤 건물 그림 (art/bg-night.svg), 못 불러오면 남색 바탕
    let g = `<rect width="360" height="300" fill="#1d2a44"/><image href="art/bg-night.svg" x="0" y="0" width="360" height="300" preserveAspectRatio="none"/>`;
    // 층 바닥선·층 번호
    for (let f = 1; f <= P.floors; f++) {
      const y = fy(f) + 22, on = ready && f === near;
      g += `<rect x="0" y="${y}" width="360" height="4" fill="${on ? '#ffd166' : '#33466b'}"/>`;
      g += `<text x="222" y="${fy(f) + 7}" font-size="20" font-weight="900" fill="${FC[f - 1]}" font-family="sans-serif">${f}층</text>`;
    }
    // 승강기 통로
    g += `<rect x="146" y="14" width="68" height="${fy(1) + 24 - 14}" fill="#0f1830"/>`;
    // 대기줄 (맨 앞이 통로 쪽)
    s.queues.forEach((q, i) => {
      q.forEach((p, k) => {
        const x = 124 - k * 28, y = fy(i + 1), w = 22 * Math.max(0, p.pat / p.maxPat), low = p.pat / p.maxPat < 0.3;
        const blink = low && Math.floor(s.t * 5) % 2 === 0;
        // 참을성 30% 밑이면 화난 얼굴 뱃지 (art/angry.svg) 오른쪽 위
        const mad = low ? `<image href="art/angry.svg" x="${x + 4}" y="${y - 18}" width="12" height="12"/>` : '';
        g += person(x, y - 4, p, 12, `<rect x="${x - 11}" y="${y + 11}" width="22" height="5" rx="2" fill="#0007"/><rect x="${x - 11}" y="${y + 11}" width="${w}" height="5" rx="2" fill="${blink ? '#ff3b3b' : low ? '#ff6b6b' : '#4ade80'}"/>${mad}`);
      });
    });
    // 승강기 칸 (art/car.svg). 정전 중엔 회색 덮개
    const cy = fy(pos) - 0;
    const cap = L.capacity(s), top = s.cars[s.cars.length - 1];
    const bk = s.t - bounceT, bw = bk >= 0 && bk < 0.25 ? Math.sin(bk / 0.25 * Math.PI) : 0;
    g += `<image href="art/car.svg" x="${148 - 4 * bw}" y="${cy - 31 - 3 * bw}" width="${64 + 8 * bw}" height="${52 + 6 * bw}"/>`;
    outs = outs.filter((o) => o.until > s.t);
    outs.forEach((o) => { const k = 1 - (o.until - s.t) / 0.5; g += `<g opacity="${1 - k}">${person(180 + o.dir * (30 + 60 * k), o.y - 20 * Math.sin(k * Math.PI) - 4, o.p, 12)}</g>`; });
    if (s.holdLeft > 0) g += `<rect x="146" y="${cy - 33}" width="68" height="56" rx="10" fill="none" stroke="#5aa9ff" stroke-width="3" stroke-dasharray="6 4"/>`;
    const wl = L.warnLeft(s);
    if (s.t < s.outageUntil || (wl > 0 && Math.floor(s.t * 4) % 2 === 0)) g += `<rect x="148" y="${cy - 31}" width="64" height="52" rx="10" fill="#555a6b" opacity=".6"/>`;
    g += `<text x="180" y="${cy + 8}" text-anchor="middle" font-size="24" font-weight="900" fill="${top ? FC[top.to - 1] : '#8a93ad'}" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${top ? top.to : '·'}</text>`;
    g += `<polygon points="${pos > 1 && L.dirNow(s) < 0 ? '180,' + (cy + 20) + ' 174,' + (cy + 13) + ' 186,' + (cy + 13) : '180,' + (cy - 20) + ' 174,' + (cy - 13) + ' 186,' + (cy - 13)}" fill="#ffd166" opacity=".85"/>`;
    // 타이밍 띠: 다가오는 층에서 띠가 줄어들다 문이 열리는 구간에 닿으면 '지금!'
    {
      const dr = L.dirNow(s), nf = dr > 0 ? Math.ceil(pos - 1e-9) : Math.floor(pos + 1e-9), d = Math.abs(pos - nf);
      if (nf >= 1 && nf <= P.floors && d <= 1 && d > P.tolerance) {
        const k = (d - P.tolerance) / (1 - P.tolerance), w = 64 * k + 4;
        g += `<rect x="${180 - w / 2}" y="${fy(nf) + 14}" width="${w}" height="6" rx="3" fill="#ffd166" opacity="${0.35 + 0.5 * (1 - k)}"/>`;
      } else if (ready) {
        g += `<rect x="148" y="${fy(near) + 14}" width="64" height="6" rx="3" fill="#4ade80"/><text x="180" y="${fy(near) - 34}" text-anchor="middle" font-size="16" font-weight="900" fill="#4ade80" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('now')}</text>`;
      }
    }
    // 목표 강조: 맨 위 손님이 내릴 층 테두리 깜빡 (첫 하차 전엔 더 크게)
    if (top && s.phase === 'play') {
      const strong = s.delivered === 0, on = Math.floor(s.t * 3) % 2 === 0;
      g += `<rect x="2" y="${fy(top.to) - 27}" width="356" height="52" rx="8" fill="none" stroke="${FC[top.to - 1]}" stroke-width="${strong ? 4 : 2}" opacity="${on ? (strong ? 0.95 : 0.5) : 0.15}"/>`;
      if (strong) g += `<text x="8" y="${fy(top.to) - 31}" font-size="15" font-weight="800" fill="${FC[top.to - 1]}" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('goal', top.to)}</text>`;
    }
    // 맨 위 두 명이 같은 층행이면 '×2 연속' 표시
    { const sc = s.cars.length, t2 = s.cars[sc - 2];
      if (top && t2 && t2.to === top.to && s.phase === 'play') g += `<text x="352" y="${fy(top.to) - 31}" text-anchor="end" font-size="15" font-weight="900" fill="#ffd166" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('chain2')}</text><rect x="2" y="${fy(top.to) - 27}" width="356" height="52" rx="8" fill="none" stroke="#ffd166" stroke-width="3" opacity=".9"/>`; }
    // 손님이 떠난 층: 붉게 번쩍
    missFx = missFx.filter((m) => m.until > s.t);
    missFx.forEach((m) => { g += `<rect x="0" y="${fy(m.floor) - 27}" width="360" height="52" rx="8" fill="#ff3b3b" opacity="${0.5 * (m.until - s.t) / 0.8}"/>`; });
    if (ready) g += `<rect x="146" y="${fy(near) - 26}" width="68" height="54" rx="8" fill="none" stroke="#ffd166" stroke-width="3" opacity=".9"/>`;
    // 승강기 안 쌓임(오른쪽 패널): 맨 위가 먼저 내림
    g += `<rect x="268" y="30" width="84" height="${4 * 54 + 8}" rx="10" fill="#0f1830" stroke="#33466b" stroke-width="2"/>`;
    for (let i = 0; i < 4; i++) {
      const y = 30 + 4 + (3 - i) * 54 + 27, p = s.cars[i], blocked = i >= cap;
      g += `<rect x="274" y="${y - 25}" width="72" height="50" rx="8" fill="${blocked ? '#3a2030' : '#1a2542'}" stroke="${p && i === s.cars.length - 1 ? '#ffd166' : '#33466b'}" stroke-width="${p && i === s.cars.length - 1 ? 3 : 1}"/>`;
      if (p) g += person(310, y, p, 18);
      if (blocked) g += `<image href="art/plug.svg" x="296" y="${y - 12}" width="28" height="28"/>`;
    }
    g += `<text x="310" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#a7b4d6" font-family="sans-serif">${T('stack')}</text>`;
    { const wl2 = L.warnLeft(s); if (wl2 > 0) g += `<text x="180" y="16" text-anchor="middle" font-size="17" font-weight="900" fill="#ffb14e" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('warnCount', Math.ceil(wl2))}</text>`; }
    { const rl = L.rushLeft(s), rw = L.rushWarnLeft(s);
      if (rl > 0) g += `<rect x="0" y="0" width="360" height="300" fill="none" stroke="#ff4d4d" stroke-width="${Math.floor(s.t * 4) % 2 ? 6 : 3}" opacity=".7"/><text x="180" y="16" text-anchor="middle" font-size="17" font-weight="900" fill="#ff6b6b" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('rushCount', Math.ceil(rl))}</text>`;
      else if (rw > 0 && Math.floor(s.t * 4) % 2 === 0) g += `<text x="180" y="16" text-anchor="middle" font-size="17" font-weight="900" fill="#ff9f43" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('rushWarnCount', Math.ceil(rw))}</text>`; }
    g += `<text x="8" y="16" font-size="13" font-weight="800" fill="#ffd166" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('bestChainLive', s.bestChain)}</text>`;
    // 짧은 팝업 글자 (img 가 있으면 아이콘)
    flashes = flashes.filter((f) => f.until > s.t);
    flashes.forEach((f) => {
      const dy = f.y - (0.9 - (f.until - s.t)) * 25, op = Math.min(1, (f.until - s.t) * 2);
      g += f.img
        ? `<image href="${f.img}" x="${f.x - 14}" y="${dy - 14}" width="28" height="28" opacity="${op}"/>`
        : `<text x="${f.x}" y="${dy}" text-anchor="middle" font-size="18" font-weight="900" fill="${f.c}" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif" opacity="${op}">${f.text}</text>`;
    });
    $('board').innerHTML = g;
    $('score').textContent = T('score', s.score);
    $('hearts').textContent = '♥'.repeat(s.hearts) + '♡'.repeat(P.hearts - s.hearts);
    $('hearts').style.color = '#ff5e7a';
    $('timeLab').textContent = T('timeLeft', Math.max(0, Math.ceil(P.duration - s.t)));
    if (noteT > 0 && (noteT -= 1) === 0) $('msg').innerHTML = '&nbsp;';
  }

  function note(text) { $('msg').textContent = text; noteT = 150; }
  function say(x, y, text, c, img) { flashes.push({ x, y, text, c, img, until: s.t + 0.9 }); }

  function doTap() {
    if (!running) return;
    $('finger').hidden = true;
    const r = L.tap(s);
    if (!r.ok) { if (r.why === 'between') { J.sfx('error'); note(r.early ? T('tooEarly', r.arrow === 'up') : T('tooLate', r.arrow === 'up')); } return; }
    const y = fy(r.floor);
    bounceT = s.t;
    r.out.forEach((p, i) => outs.push({ p, y: fy(r.floor) + 0, dir: i % 2 ? 1 : -1, until: s.t + 0.5 }));
    if (r.out.length) {
      for (let k = 0; k < r.out.length; k++) setTimeout(() => ping(r.floor - 1 + k, 0.07), k * 90);
      J.sfx(r.chain > 1 ? 'up' : 'coin'); J.bump($('score'));
      say(180, y - 30, `+${r.points}`, '#ffd166');
      if (r.chain > 1) { say(180, y - 52, T('chain', r.chain), '#fff'); J.flash('#ffd16655'); }
    }
    if (r.perfect) say(180, y - 70, T('perfect'), '#4ade80');
    if (r.boarded) J.sfx('tap');
    if (r.full) { note(T('full')); J.sfx('error'); }
    else if (!r.out.length && !r.boarded) { note(T('nothing')); J.sfx('error'); }
  }

  function doHold() {
    if (!running) return;
    if (L.hold(s)) { J.sfx('up'); note(T('holdNote')); J.flash('#5aa9ff44'); updHold(); }
  }
  function updHold() { const b = $('hold'); b.disabled = s.holdUsed; b.textContent = s.holdLeft > 0 ? T('holdOn', Math.ceil(s.holdLeft)) : s.holdUsed ? T('holdUsed') : T('hold'); }

  function handleEvents() {
    updHold();
    for (const e of s.events.splice(0)) {
      if (e.type === 'leave') { J.sfx('hit'); J.shake($('boardwrap')); J.buzz && J.buzz(60); say(100, fy(e.floor) - 24, '', '#ff6b6b', 'art/angry.svg'); note(T('leaveAt', e.floor)); missFx.push({ floor: e.floor, until: s.t + 0.8 }); }
      if (e.type === 'vip') { note(T('vipNote')); J.sfx('up'); }
      if (e.type === 'rushWarn') { note(T('rushWarnNote')); J.sfx('error'); }
      if (e.type === 'rush') { note(T('rushNote')); J.sfx('up'); J.flash('#ff4d4d44'); }
      if (e.type === 'rushEnd') { note(T('rushEndNote')); J.sfx('coin'); }
      if (e.type === 'warn') { note(T('warnNote')); J.sfx('error'); }
      if (e.type === 'outage') { note(T('outageNote')); J.sfx('lose'); J.flash('#00000066'); }
      if (e.type === 'power') { note(T('powerNote')); J.sfx('up'); }
    }
  }

  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0); lastTs = ts;
    L.step(s, dt);
    handleEvents(); floorSound(); draw(); showNext();
    if (s.phase !== 'play') return finish();
    requestAnimationFrame(frame);
  }

  function finish() {
    running = false;
    const n = s.delivered, key = daily ? 'today:' + todayKey : 'best';
    const prev = daily ? J.load(key, 0) : best, isNew = n > prev;
    if (isNew) { J.save(key, n); if (!daily) best = n; }
    J.sfx(s.phase === 'won' ? 'win' : 'lose');
    $('dnTitle').textContent = s.phase === 'won' ? T('win') : T('lose');
    $('dnTotal').textContent = T('result', n, s.bestChain);
    $('dnScore').textContent = T('score', s.score);
    $('dnNew').textContent = isNew ? T('newBest') : '';
    $('dnGap').textContent = !isNew && prev > n ? T('gap', prev - n + 1) : '';
    const w = L.worstFloor(s);
    $('dnWorst').textContent = w ? T('worst', w.floor, w.n) : T('noWorst'); $('dnToast').textContent = '';
    setTimeout(() => { $('doneOv').hidden = false; }, 500);
  }

  function drawCard() {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#1d2b4f'); bg.addColorStop(1, '#0d1226');
    g.fillStyle = bg; g.fillRect(0, 0, 600, 400);
    // 건물 그림: 게임과 같은 층 색 5종(art.md) 띠 + 맨 아래 승강기 칸(art/car.svg 와 같은 모양)
    const fl = P.floors, bx = 40, bw = 150, fh = 56, by = 60, font = 'system-ui,"Apple SD Gothic Neo","Malgun Gothic",sans-serif';
    const FC = ['#ff6b6b', '#ffb14e', '#ffd166', '#4ade80', '#5aa9ff'];
    for (let i = 0; i < fl; i++) {
      const y = by + (fl - 1 - i) * fh; // 1층이 맨 아래
      g.fillStyle = '#243659'; g.fillRect(bx, y, bw, fh - 4);
      g.fillStyle = FC[i]; g.fillRect(bx, y, 10, fh - 4);
      g.fillStyle = FC[i]; g.font = `bold 22px ${font}`; g.textAlign = 'left'; g.fillText(`${i + 1}층`, bx + 22, y + fh / 2 + 6);
    }
    const cy = by + (fl - 1) * fh + 2, cx = bx + bw - 66; // 칸은 맨 아래층 오른쪽에 선다 (층 글자와 안 겹치게)
    // 둥근 사각형 (roundRect 를 안 쓴다: 구형 폰 브라우저에서 저장이 깨지지 않게)
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    g.fillStyle = '#6f7ea3'; rr(cx - 2, cy - 2, 56, 48, 10); g.fill();
    g.fillStyle = s.phase === 'won' ? '#dfe6f6' : '#9aa6c4'; rr(cx, cy, 52, 44, 9); g.fill();
    g.fillStyle = '#1b2a4a'; rr(cx + 6, cy + 5, 40, 8, 4); g.fill();
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(cx + 16, cy + 9, 2.6, 0, 7); g.fill(); g.beginPath(); g.arc(cx + 36, cy + 9, 2.6, 0, 7); g.fill();
    g.fillStyle = '#b5c1dd'; g.fillRect(cx + 6, cy + 16, 40, 24);
    g.fillStyle = '#7d8db2'; g.fillRect(cx + 25, cy + 16, 2, 24);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `bold 30px ${font}`; g.fillText(T('cardTitle'), 230, 80);
    g.font = `bold 44px ${font}`; g.fillStyle = '#ffd23f'; g.fillText(T('cardDeliv', s.delivered), 230, 160);
    g.font = `bold 28px ${font}`; g.fillStyle = '#fff'; g.fillText(T('cardChain', s.bestChain), 230, 215); g.fillText(T('cardScore', s.score), 230, 255);
    g.font = `20px ${font}`; g.fillStyle = '#9fb3e8'; g.fillText(daily ? T('cardDate', todayKey) : T('cardNormal'), 230, 320);
    g.fillText(s.phase === 'won' ? T('win') : T('lose'), 230, 352);
    return c;
  }
  function cardBlob() { return new Promise((res) => drawCard().toBlob(res, 'image/png')); }
  function toastCard(k) { $('dnToast').textContent = T(k); }
  async function saveCard() {
    try {
      const b = await cardBlob(), a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = 'stack-lift.png'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000); toastCard('cardSaved');
    } catch (e) { toastCard('cardFail'); }
  }
  async function copyCard() {
    try { const b = await cardBlob(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); toastCard('cardCopied'); }
    catch (e) { toastCard('cardFail'); }
  }

  async function begin(isDaily) {
    daily = isDaily; todayKey = todayStr();
    if (!begin.P) { const res = await fetch('balance.json', { cache: 'no-store' }); begin.P = L.paramsFrom(await res.json()); }
    P = begin.P;
    s = L.newRun(P, daily ? seedOf(todayKey) : (Math.random() * 2 ** 31) | 0);
    flashes = []; outs = []; lastPos = 1; bounceT = -9; noteT = 0; $('msg').innerHTML = '&nbsp;'; note(T('graceHint')); noteT = 600;
    $('startOv').hidden = true; $('doneOv').hidden = true;
    draw();
    const first = !J.load('played', false);
    if (first) { J.save('played', true); const f = $('finger'); f.hidden = false; f.style.left = '150px'; f.style.top = '230px'; setTimeout(() => { f.hidden = true; }, 6000); }
    running = true; lastTs = performance.now(); requestAnimationFrame(frame);
  }

  function init() {
    document.title = T('title');
    $('stTitle').textContent = T('title'); $('stSub').textContent = T('sub'); $('stHint').textContent = T('startHint');
    $('stBest').textContent = T('bestLine', best);
    $('stToday').textContent = T('todayBest', J.load('today:' + todayStr(), 0));
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('dailyBtn');
    $('door').textContent = T('open'); $('rulesTitle').textContent = T('rulesTitle'); $('rules').textContent = T('rules');
    $('dnAgain').textContent = T('again'); $('dnDaily').textContent = T('daily');
    $('startBtn').onclick = () => begin(false); $('dailyBtn').onclick = () => begin(true);
    $('dnSave').textContent = T('saveCard'); $('dnCopy').textContent = T('copyCard'); $('dnSave').onclick = saveCard; $('dnCopy').onclick = copyCard;
    $('dnAgain').onclick = () => begin(false); $('dnDaily').onclick = () => begin(true);
    $('hold').textContent = T('hold'); $('hold').onclick = doHold;
    const press = (e) => { e.preventDefault(); doTap(); };
    $('door').addEventListener('pointerdown', press);
    $('boardwrap').addEventListener('pointerdown', press);
    addEventListener('keydown', (e) => { if (e.code === 'KeyH') doHold(); if (e.code === 'Space') { e.preventDefault(); doTap(); } });
    // 시작 화면 뒤에 보이는 빈 건물
    fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); s = L.newRun(P, 1); draw(); });
  }
  init();
})();
