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
    assert.match(f, /^\d+\.svg$/);
    assert.doesNotMatch(src, /<script|on[a-z]+=|href="http|<foreignObject/i, f);
  }
});
