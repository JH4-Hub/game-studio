#!/usr/bin/env node
// ✨ 품질 점검표 (AI 비용 0원) — 퀄리티 단계에서 게임을 실제로 띄워 "출시해도 될 만큼 다듬었나"를 항목별로 검사
//   node tools/quality.mjs <슬러그> [--save]
//   → .studio/quality.json (그리고 --save 면 web/games/<슬러그>/quality.json — 앱 카드의 점검표)
// 필요: npm i --no-save playwright-core  +  크롬 (CHROME 환경변수로 경로 변경 가능)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const [slug, flag] = process.argv.slice(2);
if (!slug || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) { console.error('사용: node tools/quality.mjs <슬러그> [--save]'); process.exit(2); }
const DIR = path.join(WEB, 'games', slug);
if (!fs.existsSync(path.join(DIR, 'index.html'))) { console.error(`web/games/${slug}/index.html 없음`); process.exit(2); }

const missing = [];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, path.normalize(p));
  if (!f.startsWith(WEB) || !fs.existsSync(f)) { missing.push(p); res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const url = `${base}/games/${slug}/`;

const { chromium } = await import('playwright-core');
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required'] });

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return errors;
}

// 화면 배치 검사 (shot.mjs 와 같은 기준)
const layoutOf = (page) => page.evaluate(() => {
  const W = innerWidth, out = { overflowX: document.documentElement.scrollWidth > W + 1, offscreen: 0, tinyText: 0, smallButtons: 0 };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if ((r.right > W + 2 || r.left < -2) && cs.position !== 'fixed') out.offscreen++;
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 12) out.tinyText++;
    if ((el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && (r.height < 40 || r.width < 40)) out.smallButtons++;
  }
  return out;
});

async function poke(page, n, w, h) { // 시작 버튼 → 아무 버튼이나 여러 번 (사람처럼 막 눌러 보기)
  const first = page.locator('button:visible').first();
  if (await first.count()) await first.click({ timeout: 1500 }).catch(() => {});
  for (let i = 0; i < n; i++) {
    const btns = page.locator('button:visible:not([disabled]), canvas:visible');
    const c = await btns.count();
    if (c) await btns.nth((i * 7) % c).click({ timeout: 800, force: true }).catch(() => {});
    else await page.mouse.click(w / 2, h * 0.6);
    await page.waitForTimeout(120);
  }
}

const items = [];
const add = (id, label, ok, note = '') => items.push({ id, label, ok: !!ok, note });

// ① 휴대폰 화면
const phone = await browser.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const pErr = watch(phone);
const t0 = Date.now();
await phone.goto(url, { waitUntil: 'load' });
const loadMs = Date.now() - t0;
await phone.waitForTimeout(800);
const first = await phone.evaluate(() => {
  const txt = document.body.innerText || '';
  const h = document.querySelector('h1, .title, header h2');
  const howto = !!document.querySelector('details.howto, details, [data-howto], #howto, .howto') || /규칙|방법|어떻게/.test(txt);
  const mute = [...document.querySelectorAll('button')].some((b) => /🔊|🔇|소리/.test(b.textContent + (b.getAttribute('aria-label') || '')));
  return { title: !!(h && h.textContent.trim()), howto, mute, usesAudio: /AudioContext|Juice\.sfx|sfx\(/.test([...document.scripts].map((s) => s.textContent).join('')) };
});
const srcs = fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(DIR, f), 'utf8')).join('\n');
const usesAudio = first.usesAudio || /AudioContext|Juice\.sfx|\bsfx\(/.test(srcs);
add('title', '첫 화면에 게임 제목이 보임', first.title);
add('howto', '규칙·하는 법 설명이 있음', first.howto);
add('mute', '소리 끄기 버튼', !usesAudio || first.mute || /Juice\.mute|mute\(/.test(srcs), usesAudio ? '' : '소리 없는 게임');
await poke(phone, 30, 360, 740);
await phone.waitForTimeout(600);
const pl = await layoutOf(phone);
add('phoneLayout', '휴대폰 화면에서 안 넘치고 글자·버튼 크기 충분', !pl.overflowX && !pl.offscreen && !pl.tinyText && !pl.smallButtons,
  [pl.overflowX && '가로 넘침', pl.offscreen && `화면 밖 ${pl.offscreen}곳`, pl.tinyText && `작은 글자 ${pl.tinyText}곳`, pl.smallButtons && `작은 버튼 ${pl.smallButtons}개`].filter(Boolean).join(', '));
const saved = await phone.evaluate(() => Object.keys(localStorage).length);
add('save', '최고 기록·진행이 저장됨', saved > 0 || /Juice\.save|localStorage/.test(srcs), saved ? '' : '30번 눌러 봤을 땐 저장 안 됨');
add('phoneErrors', '막 눌러도 오류 없음 (휴대폰)', pErr.length === 0, pErr.slice(0, 2).join(' / '));
add('loadFast', '1.5초 안에 뜸', loadMs < 1500, `${loadMs}ms`);

// ② 컴퓨터 화면
const desk = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const dErr = watch(desk);
await desk.goto(url, { waitUntil: 'load' });
await desk.waitForTimeout(600);
await poke(desk, 10, 1280, 800);
const dl = await desk.evaluate(() => {
  const main = document.querySelector('.stage, main, #app, #game, body > div');
  const r = main ? main.getBoundingClientRect() : { left: 0, right: innerWidth, width: innerWidth };
  return { overflowX: document.documentElement.scrollWidth > innerWidth + 1, centered: Math.abs(r.left - (innerWidth - r.right)) < 40 || r.width > innerWidth * 0.9, width: Math.round(r.width) };
});
add('desktop', '컴퓨터 화면에서도 가운데에 반듯하게', !dl.overflowX && dl.centered && dErr.length === 0, [dl.overflowX && '가로 넘침', !dl.centered && '한쪽으로 쏠림', dErr[0]].filter(Boolean).join(', '));

// ②-2 가로 16:9 (웹게임 포털 창 크기: 작은 창 821×462, 큰 창 1280×720)
{
  const notes = []; let ok = true;
  for (const [w, h] of [[821, 462], [1280, 720]]) {
    const pg = await browser.newPage({ viewport: { width: w, height: h } });
    const err = watch(pg);
    await pg.goto(url, { waitUntil: 'load' });
    await pg.waitForTimeout(700);
    await poke(pg, 6, w, h);
    await pg.waitForTimeout(400);
    const r = await pg.evaluate(() => {
      const land = document.documentElement.classList.contains('land');
      const sc = +(document.documentElement.dataset.scale || 1);
      const st = document.querySelector('.stage, body > main');
      const b = st ? st.getBoundingClientRect() : { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
      const inside = b.left >= -2 && b.top >= -2 && b.right <= innerWidth + 2 && b.bottom <= innerHeight + 2;
      let cut = 0;
      for (const z of document.querySelectorAll('.zone-play, .zone-side')) if (z.scrollHeight > z.clientHeight + 4) cut++;
      let minFont = 99;
      for (const el of document.querySelectorAll('.stage *, body > main *')) {
        const cs = getComputedStyle(el), rr = el.getBoundingClientRect();
        if (!rr.width || cs.visibility === 'hidden' || cs.display === 'none') continue;
        if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) minFont = Math.min(minFont, parseFloat(cs.fontSize) * sc);
      }
      return { land, inside, cut, minFont: Math.round(minFont * 10) / 10, scrollY: document.documentElement.scrollHeight > innerHeight + 2 };
    });
    const bad = [!r.land && '가로 배치 없음 (shared/layout.js)', !r.inside && '화면 밖으로 나감', r.cut && `잘린 구역 ${r.cut}곳`, r.minFont < 10 && `글자 ${r.minFont}px로 너무 작음`, err[0]].filter(Boolean);
    if (bad.length) { ok = false; notes.push(`${w}×${h}: ${bad.join(', ')}`); }
    await pg.close();
  }
  add('landscape', '가로 16:9 화면(웹 포털)에서 꽉 차고 안 잘림', ok, notes.join(' / '));
}

// ③ 봇이 오래 플레이해도 멀쩡한가 (봇 연결된 게임만)
if (/GameBot/.test(srcs)) {
  const bot = await browser.newPage({ viewport: { width: 360, height: 740 } });
  const bErr = watch(bot);
  await bot.goto(url + '?bot', { waitUntil: 'load' });
  await bot.waitForTimeout(800);
  await bot.click('.botbar [data-sp="2"]').catch(() => {});
  await bot.waitForTimeout(20000);
  const info = await bot.evaluate(() => (document.querySelector('.botctl b') || {}).textContent || '');
  const moves = +(info.match(/(\d+)번 누름/) || [0, 0])[1];
  add('botLong', '봇이 20초 동안 쉬지 않고 플레이 (멈춤·오류 없음)', moves >= 15 && bErr.length === 0, `${moves}번 누름${bErr[0] ? ' / ' + bErr[0] : ''}`);
}

// ④ 파일
const size = fs.readdirSync(DIR, { recursive: true }).map((f) => path.join(DIR, f)).filter((f) => fs.statSync(f).isFile() && !f.endsWith('shot.png'))
  .reduce((a, f) => a + fs.statSync(f).size, 0);
add('size', '게임 용량 1MB 이하', size < 1024 * 1024, `${Math.round(size / 1024)}KB`);
add('files', '없는 파일을 부르지 않음', missing.filter((m) => !m.includes('quality')).length === 0, [...new Set(missing)].slice(0, 3).join(', '));

await browser.close();
server.close();

const pass = items.filter((i) => i.ok).length;
const out = { date: new Date().toISOString().slice(0, 10), score: Math.round((100 * pass) / items.length), pass, total: items.length, items };
fs.mkdirSync(path.join(ROOT, '.studio'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.studio', 'quality.json'), JSON.stringify(out, null, 2));
if (flag === '--save') fs.writeFileSync(path.join(DIR, 'quality.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`✨ 품질 점검표 ${pass}/${items.length} (${out.score}점)`);
for (const i of items) console.log(`${i.ok ? '✅' : '❌'} ${i.label}${i.note ? ' — ' + i.note : ''}`);
