// 공통 게임 키트 — 손맛 연출·효과음·저장 (디자인부가 관리, AI 직원은 읽기만)
// 사용: <script src="../../shared/juice.js"></script> → window.Juice
//   Juice.pop('+10', x, y, color)   튀어 오르는 숫자/글자 (x,y: 화면 좌표, 생략하면 가운데)
//   Juice.shake(el)                  흔들기      Juice.bump(el)  살짝 커졌다 돌아오기
//   Juice.burst(x, y, color, n)      파티클 터뜨리기
//   Juice.flash(color)               화면 번쩍
//   Juice.sfx('tap'|'hit'|'coin'|'win'|'lose'|'up'|'error'|'whoosh')  합성 효과음
//   Juice.buzz(ms)                   진동(지원 기기)
//   Juice.mute(true/false)           소리 끄기 (localStorage 저장)
//   Juice.tween(from, to, ms, onUpdate, ease)  간단 애니메이션  · Juice.ease.outBack 등
//   Juice.save(key, obj) / Juice.load(key, fallback)  기록 저장 (게임별 접두어 자동)
(function (root) {
  'use strict';
  const NS = 'game:' + (location.pathname.split('/').filter(Boolean).slice(-1)[0] || 'x') + ':';
  let ac = null, muted = localStorage.getItem('kit:muted') === '1';

  function xy(x, y) { return [x == null ? innerWidth / 2 : x, y == null ? innerHeight / 2.4 : y]; }

  function pop(text, x, y, color) {
    [x, y] = xy(x, y);
    const el = document.createElement('div');
    el.className = 'juice-pop'; el.textContent = text;
    el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = color || 'var(--a3)';
    document.body.appendChild(el); setTimeout(() => el.remove(), 850);
  }
  function retrigger(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  const shake = (el) => retrigger(el || document.querySelector('.stage') || document.body, 'juice-shake');
  const bump = (el) => retrigger(el, 'juice-bump');
  function flash(color) {
    const el = document.createElement('div'); el.className = 'juice-flash'; el.style.background = color || '#fff';
    document.body.appendChild(el); setTimeout(() => el.remove(), 260);
  }

  // 파티클: 화면 전체를 덮는 캔버스 하나를 공유
  let cv, cx, parts = [], raf = 0;
  function ensureCanvas() {
    if (cv) return;
    cv = document.createElement('canvas');
    cv.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:38';
    document.body.appendChild(cv); cx = cv.getContext('2d');
    const fit = () => { const d = devicePixelRatio || 1; cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0); };
    fit(); addEventListener('resize', fit);
  }
  function burst(x, y, color, n) {
    ensureCanvas(); [x, y] = xy(x, y);
    for (let i = 0; i < (n || 14); i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 4;
      parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 1, r: 2 + Math.random() * 3, c: color || '#ffd166' });
    }
    if (!raf) raf = requestAnimationFrame(step);
  }
  function step() {
    cx.clearRect(0, 0, innerWidth, innerHeight);
    parts = parts.filter((p) => p.life > 0);
    for (const p of parts) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.18; p.life -= 0.025;
      cx.globalAlpha = Math.max(0, p.life); cx.fillStyle = p.c;
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, Math.PI * 2); cx.fill();
    }
    cx.globalAlpha = 1;
    raf = parts.length ? requestAnimationFrame(step) : 0;
  }

  // 효과음: WebAudio 합성 (외부 음원 없음)
  const SFX = {
    tap:    [[660, 0.04, 'square', 0.04]],
    hit:    [[180, 0.09, 'sawtooth', 0.06], [90, 0.12, 'square', 0.04, 0.03]],
    coin:   [[880, 0.06, 'triangle', 0.06], [1320, 0.1, 'triangle', 0.05, 0.06]],
    up:     [[523, 0.08, 'triangle', 0.05], [659, 0.08, 'triangle', 0.05, 0.08], [784, 0.14, 'triangle', 0.05, 0.16]],
    win:    [[523, 0.1, 'triangle', 0.06], [659, 0.1, 'triangle', 0.06, 0.1], [784, 0.1, 'triangle', 0.06, 0.2], [1047, 0.3, 'triangle', 0.06, 0.3]],
    lose:   [[392, 0.15, 'sine', 0.06], [330, 0.15, 'sine', 0.06, 0.15], [262, 0.35, 'sine', 0.06, 0.3]],
    error:  [[140, 0.12, 'square', 0.05]],
    whoosh: [[300, 0.15, 'sine', 0.03]],
  };
  function sfx(name) {
    if (muted || !SFX[name]) return;
    try {
      ac = ac || new (root.AudioContext || root.webkitAudioContext)();
      for (const [f, d, type, vol, delay] of SFX[name]) {
        const t = ac.currentTime + (delay || 0);
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.setValueAtTime(f, t);
        if (name === 'whoosh') o.frequency.exponentialRampToValueAtTime(f * 3, t + d);
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
      }
    } catch (e) { /* 소리 없이 진행 */ }
  }
  const buzz = (ms) => { if (!muted && navigator.vibrate) navigator.vibrate(ms || 30); };
  function mute(v) { muted = v == null ? !muted : !!v; localStorage.setItem('kit:muted', muted ? '1' : '0'); return muted; }

  const ease = {
    linear: (t) => t, outQuad: (t) => 1 - (1 - t) * (1 - t), inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    outBack: (t) => 1 + 2.70158 * Math.pow(t - 1, 3) + 1.70158 * Math.pow(t - 1, 2),
    outElastic: (t) => (t === 0 || t === 1 ? t : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
  };
  function tween(from, to, ms, onUpdate, ez) {
    const e = (typeof ez === 'function' ? ez : ease[ez]) || ease.outQuad, t0 = performance.now();
    return new Promise((done) => {
      (function f(now) {
        const k = Math.min(1, (now - t0) / ms); onUpdate(from + (to - from) * e(k));
        k < 1 ? requestAnimationFrame(f) : done();
      })(t0);
    });
  }
  const save = (k, v) => { try { localStorage.setItem(NS + k, JSON.stringify(v)); } catch (e) { /* 저장 실패 무시 */ } };
  const load = (k, d) => { try { const v = localStorage.getItem(NS + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };

  root.Juice = { pop, shake, bump, flash, burst, sfx, buzz, mute, tween, ease, save, load };
})(window);
