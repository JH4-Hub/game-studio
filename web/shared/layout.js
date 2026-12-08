// 세로·가로 자동 배치 — 한 게임이 휴대폰 세로(앱인토스·구글 플레이)와 가로 16:9(웹 포털) 둘 다 되게 한다.
// 사용: index.html 에 <script src="../../shared/layout.js"></script> 하나.
//   화면 틀 요소에 class="stage" (없으면 <main>), 그 안을 두 구역으로 나눈다:
//     <div class="zone-play">  게임판·적·캐릭터 (가로에선 왼쪽 크게)
//     <div class="zone-side">  점수·버튼·선택지·규칙 보기 (가로에선 오른쪽)
// 세로 화면: 지금처럼 위→아래로 흐름 (아무것도 안 바뀜).
// 가로 화면(가로/세로 ≥ 1.25): 960×540 고정 판을 화면에 꽉 맞게 확대·축소, 왼쪽 게임판 + 오른쪽 조작판.
// 게임 코드에서 지금 모드가 필요하면: window.KitLayout.mode ('port' | 'land'), 바뀔 때 'kit:layout' 이벤트.
(function () {
  'use strict';
  const W = 960, H = 540;
  const css = document.createElement('style');
  css.textContent = `
  html.land, html.land body { height:100%; overflow:hidden; }
  html.land .stage, html.land body > main.stage-auto {
    position:fixed !important; left:50%; top:50%; width:${W}px !important; height:${H}px !important; max-width:none !important;
    min-height:0 !important; margin:0 !important; padding:14px 18px !important; box-sizing:border-box;
    display:grid !important; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); column-gap:18px; align-items:stretch; overflow:hidden; }
  html.land .zone-play, html.land .zone-side { display:flex; flex-direction:column; gap:10px; min-height:0; overflow:hidden; }
  html.land .zone-play { justify-content:center; }
  html.land .zone-side { justify-content:center; }
  html.port .zone-play, html.port .zone-side { display:contents; }`;
  document.head.appendChild(css);

  const api = { mode: '', scale: 1, W, H };
  window.KitLayout = api;

  function stage() {
    const s = document.querySelector('.stage');
    if (s) return s;
    const m = document.querySelector('body > main');
    if (m) m.classList.add('stage-auto');
    return m;
  }

  function apply() {
    const el = stage();
    if (!el) return;
    const iw = innerWidth, ih = innerHeight;
    const land = iw / ih >= 1.25 && ih <= 1400;
    const mode = land ? 'land' : 'port';
    const root = document.documentElement;
    root.classList.toggle('land', land);
    root.classList.toggle('port', !land);
    if (land) {
      api.scale = Math.min(iw / W, ih / H);
      el.style.transform = `translate(-50%,-50%) scale(${api.scale})`;
    } else {
      api.scale = 1;
      el.style.transform = '';
    }
    root.dataset.scale = String(api.scale);
    if (mode !== api.mode) { api.mode = mode; dispatchEvent(new CustomEvent('kit:layout', { detail: { mode } })); }
  }
  addEventListener('resize', apply);
  addEventListener('orientationchange', () => setTimeout(apply, 120));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
})();
