// 모든 게임 폴더가 규칙(CLAUDE.md)을 지키는지 확인
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { lossOf } from '../tools/balance.mjs';
import { STAGES } from '../tools/route.mjs';

const require = createRequire(import.meta.url);
const GAMES = path.resolve('web/games');
const slugs = fs.readdirSync(GAMES).filter((s) => fs.statSync(path.join(GAMES, s)).isDirectory());

for (const slug of slugs) {
  const dir = path.join(GAMES, slug);
  const has = (f) => fs.existsSync(path.join(dir, f));
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));

  test(`${slug}: 기본 파일과 meta.json`, () => {
    assert.match(slug, /^[a-z0-9][a-z0-9-]{1,40}$/);
    for (const f of ['meta.json', 'index.html', 'logic.js', 'game.js', 'devlog.md']) assert.ok(has(f), `${f} 없음`);
    for (const k of ['slug', 'title', 'oneLine', 'genre', 'similarTo', 'difference', 'stage', 'version']) assert.ok(meta[k], `meta.${k} 없음`);
    assert.equal(meta.slug, slug);
    assert.ok(STAGES.includes(meta.stage), `알 수 없는 단계 ${meta.stage}`);
  });

  test(`${slug}: 외부 파일·라이브러리 안 씀`, () => {
    for (const f of fs.readdirSync(dir).filter((f) => /\.(html|js|css)$/.test(f))) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      assert.doesNotMatch(src, /<(script|link|img)[^>]+(src|href)=["']https?:/i, `${f}: 외부 주소 사용`);
      assert.doesNotMatch(src, /@import\s+url\(\s*["']?https?:/i, `${f}: 외부 CSS`);
    }
  });

  test(`${slug}: 규칙 코드는 Node에서도 불러짐 (봇 밸런스용)`, () => {
    assert.doesNotThrow(() => require(path.join(dir, 'logic.js')));
  });

  if (['체험', '밸런스', '완성'].includes(meta.stage)) {
    test(`${slug}: 체험판 이상은 기획서·밸런스 파일 있음`, () => {
      assert.ok(has('game.md'), 'game.md 없음');
      assert.ok(has('balance.json'), 'balance.json 없음');
    });
  }

  if (has('feedback.json')) {
    test(`${slug}: 피드백부 결과(feedback.json) 형식`, () => {
      const f = JSON.parse(fs.readFileSync(path.join(dir, 'feedback.json'), 'utf8'));
      assert.ok(Array.isArray(f.personas) && f.personas.length >= 1, 'personas 없음');
      for (const p of f.personas) assert.ok(p.who && p.quote, 'persona 에 who·quote 필요');
      assert.ok(Array.isArray(f.options) && f.options.length <= 6, 'options 0~6개');
      for (const o of f.options) assert.ok(o.id && o.title && o.why, 'option 에 id·title·why 필요');
    });
  }

  if (has('quality.json')) {
    test(`${slug}: 품질 점검표(quality.json) 형식`, () => {
      const q = JSON.parse(fs.readFileSync(path.join(dir, 'quality.json'), 'utf8'));
      assert.ok(Array.isArray(q.items) && q.items.length, 'items 없음');
      for (const i of q.items) assert.ok(i.id && i.label && typeof i.ok === 'boolean', 'item 에 id·label·ok 필요');
    });
  }

  if (has('shot.png')) {
    test(`${slug}: 화면 사진은 진짜 PNG이고 400KB 이하`, () => {
      const buf = fs.readFileSync(path.join(dir, 'shot.png'));
      assert.equal(buf.subarray(1, 4).toString(), 'PNG');
      assert.ok(buf.length < 400 * 1024, `shot.png 가 너무 큼 (${Math.round(buf.length / 1024)}KB)`);
    });
  }

  if (has('art')) {
    test(`${slug}: art/ 그림은 안전한 SVG만`, () => {
      for (const a of fs.readdirSync(path.join(dir, 'art'))) {
        assert.match(a, /\.svg$/, `${a}: art 폴더엔 SVG만`);
        const svg = fs.readFileSync(path.join(dir, 'art', a), 'utf8');
        assert.doesNotMatch(svg, /<script|foreignObject|href=["']https?:|on[a-z]+=/i, `${a}: 스크립트·외부 주소 금지`);
      }
    });
  }

  // 밸런스 단계부터는 봇 플레이 다시보기가 필수 (대표가 앱에서 봇이 하는 걸 봄)
  if (has('sim.js') && (['밸런스', '퀄리티', '완성'].includes(meta.stage) || fs.readFileSync(path.join(dir, 'game.js'), 'utf8').includes('GameBot'))) {
    test(`${slug}: 봇 플레이 다시보기 연결`, () => {
      assert.match(fs.readFileSync(path.join(dir, 'game.js'), 'utf8'), /window\.GameBot\s*=/, 'game.js 에 window.GameBot 이 없음 (studio/roles/balancer.md 1-1)');
      const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
      assert.match(html, /<script src="sim\.js"><\/script>/, 'index.html 에 sim.js 없음');
      assert.match(html, /shared\/botplay\.js/, 'index.html 에 ../../shared/botplay.js 없음');
      const sim = fs.readFileSync(path.join(dir, 'sim.js'), 'utf8');
      assert.match(sim, /typeof require === 'function'/, 'sim.js 가 브라우저에서도 불러지게 require 를 감싸야 함');
    });
  }

  if (has('sim.js')) {
    test(`${slug}: 봇 결과가 목표 지표 안에 있음`, () => {
      const b = JSON.parse(fs.readFileSync(path.join(dir, 'balance.json'), 'utf8'));
      const { simulate } = require(path.join(dir, 'sim.js'));
      const P = { ...Object.fromEntries(Object.entries(b.params).map(([k, v]) => [k, v.value])), ...b.fixed };
      const m1 = simulate(P, b.sim);
      assert.deepEqual(simulate(P, b.sim), m1, '같은 씨앗이면 같은 결과여야 함');
      for (const [k, v] of Object.entries(b.params)) assert.ok(v.value >= v.min && v.value <= v.max, `${k} 범위 밖`);
      assert.equal(lossOf(m1, b.targets), 0, `목표 밖: ${JSON.stringify(m1)}`);
    });
  }
}

test('아이디어 예상 화면 그림은 안전한 SVG만', () => {
  const dir = path.resolve('web/ideas');
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    if (f === 'rank.json' || f === 'autopilot.json') { JSON.parse(src); continue; } // 추천 점수 · 자동 개발 소식
    assert.match(f, /^\d+\.svg$/);
    assert.doesNotMatch(src, /<script|on[a-z]+=|href="http|<foreignObject/i, f);
  }
});

test('공통 연출 도구(web/shared)가 있음', () => {
  for (const f of ['kit.css', 'juice.js']) assert.ok(fs.existsSync(path.resolve('web/shared', f)), `${f} 없음`);
  const src = fs.readFileSync(path.resolve('web/shared/juice.js'), 'utf8');
  assert.doesNotMatch(src, /https?:\/\//, '외부 주소 금지');
});
