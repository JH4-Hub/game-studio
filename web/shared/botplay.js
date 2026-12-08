// 봇 플레이 다시보기 — 게임 주소 끝에 ?bot 을 붙이면 밸런스 봇이 진짜 화면을 직접 눌러 가며 플레이한다.
// AI 비용 0원 (봇은 게임 안의 규칙 코드로 판단).
//
// 게임 쪽 약속 (game.js 에서 만들어 둠):
//   window.GameBot = {
//     next()  → 지금 눌러야 할 화면 요소(Element). 기다려야 하면 'wait', 게임이 끝났으면 null
//     say()   → (선택) 봇이 왜 그렇게 하는지 한 줄 ("피가 적어서 방어 2개")
//     restart() → (선택) 새 판 시작
//   }
(function () {
  'use strict';
  if (!/[?&]bot\b/.test(location.search)) return;

  const SPEEDS = [{ label: '🐢 느리게', ms: 1400 }, { label: '▶ 보통', ms: 700 }, { label: '⏩ 빠르게', ms: 250 }];
  let speed = 1, paused = false, timer = null, moves = 0, games = 0;

  const css = document.createElement('style');
  css.textContent = `
  .botbar{position:fixed;left:0;right:0;top:0;z-index:99999;display:flex;flex-wrap:wrap;gap:6px;align-items:center;
    padding:8px 10px;background:#111c;color:#fff;font:600 14px/1.3 system-ui,sans-serif;backdrop-filter:blur(6px)}
  .botbar b{flex:1 1 100%}
  .botbar button{min-height:40px;padding:0 12px;border:0;border-radius:10px;background:#fff2;color:#fff;font:inherit}
  .botbar button.on{background:#ffd166;color:#222}
  .botctl{display:flex;flex-wrap:wrap;gap:6px;align-items:center;width:100%}
  .botsay{width:100%;min-height:1.4em;color:#ffd166;font:500 14px/1.4 system-ui,sans-serif}
  .botfinger{position:fixed;z-index:99998;width:34px;height:34px;margin:-6px 0 0 -10px;font-size:30px;pointer-events:none;
    transition:left .25s ease,top .25s ease,transform .12s;filter:drop-shadow(0 2px 3px #0008)}
  .botfinger.tap{transform:scale(.8)}
  .bothit{outline:3px solid #ffd166 !important;outline-offset:2px}`;
  document.head.appendChild(css);

  const bar = document.createElement('div');
  bar.className = 'botbar';
  const ctl = document.createElement('div');
  ctl.className = 'botctl';
  const sayBox = document.createElement('div');
  sayBox.className = 'botsay';
  bar.append(ctl, sayBox);
  const finger = document.createElement('div');
  finger.className = 'botfinger';
  finger.textContent = '👆';
  finger.style.left = '50%'; finger.style.top = '60%';

  function drawBar() {
    ctl.innerHTML = `<b>🤖 봇이 플레이하는 중 · ${games + 1}판째 · ${moves}번 누름</b>`
      + SPEEDS.map((s, i) => `<button data-sp="${i}" class="${i === speed ? 'on' : ''}">${s.label}</button>`).join('')
      + `<button data-pause>${paused ? '▶ 계속' : '⏸ 멈춤'}</button>`;
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.sp) speed = +b.dataset.sp;
    if (b.hasAttribute('data-pause')) paused = !paused;
    drawBar(); schedule(0);
  });

  function schedule(ms) { clearTimeout(timer); timer = setTimeout(tick, ms == null ? SPEEDS[speed].ms : ms); }

  function tick() {
    if (paused) return;
    const bot = window.GameBot;
    if (!bot) { sayBox.textContent = '이 게임은 아직 봇 보기를 지원하지 않아요.'; return; }
    let el;
    try { el = bot.next(); } catch (e) { sayBox.textContent = '봇 오류: ' + e.message; return; }
    if (el === 'wait') return schedule(200);
    if (!el) {
      games++;
      sayBox.textContent = (bot.say && bot.say()) || '한 판 끝!';
      drawBar();
      if (bot.restart) { setTimeout(() => { bot.restart(); schedule(); }, 2500); }
      return;
    }
    sayBox.textContent = (bot.say && bot.say()) || '';
    el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect();
    finger.style.left = (r.left + r.width / 2) + 'px';
    finger.style.top = (r.top + r.height / 2) + 'px';
    el.classList.add('bothit');
    setTimeout(() => {
      finger.classList.add('tap');
      setTimeout(() => finger.classList.remove('tap'), 120);
      el.classList.remove('bothit');
      el.click();
      moves++; drawBar();
      schedule();
    }, Math.min(300, SPEEDS[speed].ms / 2));
  }

  function boot() {
    document.body.append(bar, finger);
    drawBar();
    document.body.style.paddingTop = (bar.offsetHeight + 4) + 'px';
    schedule(1200);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
