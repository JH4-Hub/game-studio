#!/usr/bin/env node
// 화면 사진 + 자동 화면 검사 (AI 비용 0원)
// 휴대폰 크기(360×740)로 게임을 실제로 띄워 사진 2장 + 가로 16:9 사진 1장을 찍고, 흔한 화면 문제를 자동으로 찾는다.
//   node tools/shot.mjs <슬러그> [--save]
//   → .studio/shots/<슬러그>-start.png, -play.png, checks.json
//   --save 면 web/games/<슬러그>/shot.png (앱 카드용 사진)도 저장
// 필요: npm i --no-save playwright-core  +  크롬 (GitHub 실행기에는 기본 설치, 경로는 CHROME 환경변수로 바꿀 수 있음)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');
const [slug, flag] = process.argv.slice(2);
if (!slug || !/^[a-z0-9][a-z0-9-]{1,40}$/.test(slug)) { console.error('사용: node tools/shot.mjs <슬러그> [--save]'); process.exit(2); }
const OUT = path.join(ROOT, '.studio', 'shots');
fs.mkdirSync(OUT, { recursive: true });

const missing = [];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/favicon.ico') { res.writeHead(204); res.end(); return; }
  if (!p.startsWith('/games/') && !p.startsWith('/shared/')) { /* 게임과 공통 키트 외에는 404 로 기록 */ }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(WEB, path.normalize(p));
  if (!f.startsWith(WEB) || !fs.existsSync(f)) { missing.push(p); res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;

const { chromium } = await import('playwright-core');
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push('스크립트 오류: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('콘솔 오류: ' + m.text()); });
page.on('requestfailed', (r) => errors.push('불러오기 실패: ' + r.url().replace(base, '')));

await page.goto(`${base}/games/${slug}/`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.screenshot({ path: path.join(OUT, `${slug}-start.png`) });

// 조금 플레이해 보기: 시작 버튼이 있으면 누르고, 화면 가운데·버튼들을 몇 번 탭
const startBtn = page.locator('button:visible').first();
if (await startBtn.count()) await startBtn.click({ timeout: 2000 }).catch(() => {});
for (let i = 0; i < 6; i++) {
  const btns = page.locator('.stage button:visible, main button:visible, canvas:visible');
  const n = await btns.count();
  if (n) await btns.nth(i % n).click({ timeout: 1000, force: true }).catch(() => {});
  else await page.mouse.click(180, 420);
  await page.waitForTimeout(350);
}
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(OUT, `${slug}-play.png`) });

// 가로 16:9 사진 (웹 포털용 배치 확인)
{
  const land = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
  await land.goto(`${base}/games/${slug}/`, { waitUntil: 'load' });
  await land.waitForTimeout(1200);
  await land.screenshot({ path: path.join(OUT, `${slug}-land.png`) });
  await land.close();
}

// 자동 화면 검사
const layout = await page.evaluate(() => {
  const W = innerWidth, out = { overflowX: document.documentElement.scrollWidth > W + 1, offscreen: [], tinyText: 0, smallButtons: [] };
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if ((r.right > W + 2 || r.left < -2) && cs.position !== 'fixed' && out.offscreen.length < 5) out.offscreen.push(el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''));
    if (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(cs.fontSize) < 12) out.tinyText++;
    if ((el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && (r.height < 40 || r.width < 40) && out.smallButtons.length < 5) out.smallButtons.push((el.textContent || '').trim().slice(0, 12) || el.tagName.toLowerCase());
  }
  return out;
});
const problems = [];
if (layout.overflowX) problems.push('가로로 화면 밖까지 넘침 (옆으로 밀림)');
if (layout.offscreen.length) problems.push('화면 밖으로 나간 요소: ' + layout.offscreen.join(', '));
if (layout.tinyText) problems.push(`12px보다 작은 글자 ${layout.tinyText}곳`);
if (layout.smallButtons.length) problems.push('손가락으로 누르기 작은 버튼(40px 미만): ' + layout.smallButtons.join(', '));
problems.push(...[...new Set(missing)].map((m) => '없는 파일을 불러옴: ' + m));
problems.push(...[...new Set(errors)].slice(0, 8));
const checks = { slug, ok: problems.length === 0, problems, shots: [`${slug}-start.png`, `${slug}-play.png`, `${slug}-land.png`] };
fs.writeFileSync(path.join(OUT, 'checks.json'), JSON.stringify(checks, null, 2));

if (flag === '--save') {
  await page.screenshot({ path: path.join(WEB, 'games', slug, 'shot.png'), scale: 'css' });
}
await browser.close();
server.close();
console.log(checks.ok ? `✅ 화면 검사 통과 (${slug})` : `⚠️ 화면 문제 ${problems.length}개:\n- ` + problems.join('\n- '));
console.log(`사진: .studio/shots/${slug}-start.png, -play.png, -land.png (가로 16:9)`);
