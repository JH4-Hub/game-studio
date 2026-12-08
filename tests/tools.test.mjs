import { test } from 'node:test';
import assert from 'node:assert/strict';
import { route, parseDecision, stageOf } from '../tools/route.mjs';
import { tune, lossOf } from '../tools/balance.mjs';

test('판단 읽기: 명령 + 피드백', () => {
  assert.deepEqual(parseDecision('/보류 색을 밝게\n버튼 크게'), { decision: '보류', feedback: '색을 밝게\n버튼 크게' });
  assert.deepEqual(parseDecision('/승인'), { decision: '승인', feedback: '' });
  assert.equal(parseDecision('좋네요 /승인'), null);
  assert.equal(parseDecision('/삭제'), null);
});

test('단계 라벨 읽기', () => {
  assert.equal(stageOf([{ name: '작업중' }, { name: '단계:체험' }]), '체험');
  assert.equal(stageOf([]), '아이디어');
});

test('단계 × 판단 → 할 일 (정훈 님이 정한 흐름)', () => {
  const r = (b, s) => route(b, [`단계:${s}`]);
  assert.equal(r('/승인', '아이디어').next, '체험');
  assert.equal(r('/보류 x', '아이디어').next, '아이디어');   // 고쳐서 미리보기
  assert.equal(r('/보류 x', '아이디어').role, 'maker');
  assert.equal(r('/기각', '아이디어').action, 'reject-idea'); // 새 아이디어
  assert.equal(r('/승인', '체험').role, 'balancer');           // 봇 밸런스
  assert.equal(r('/보류', '체험').next, '체험');
  assert.equal(r('/보류 더 쉽게', '밸런스').role, 'balancer');
  assert.equal(r('/승인', '밸런스').next, '퀄리티');
  assert.equal(r('/승인', '밸런스').role, 'polisher');
  assert.equal(r('/보류 손맛 부족', '퀄리티').role, 'polisher');
  assert.equal(r('/승인', '퀄리티').next, '완성');
  assert.equal(r('/기각', '퀄리티').next, '보관');
  assert.equal(r('/기각', '밸런스').next, '보관');
  assert.equal(r('/보류', '완성').next, '밸런스');
  assert.equal(r('/승인', '정비').action, 'fix');      // 정비: 승인 → 고치고 반영
  assert.equal(r('/보류 다른 방법', '정비').action, 'replan');
  assert.equal(r('/기각', '정비').action, 'close');
});

test('밸런스 도구: 장난감 게임의 수치를 목표로 맞춤', () => {
  const balance = {
    params: { a: { value: 1, min: 0, max: 20, step: 1 }, b: { value: 5, min: 0, max: 10, step: 0.5, tune: false } },
    targets: { score: { min: 10, max: 11 } }, sim: {},
  };
  const simulate = (p) => ({ score: p.a * 2 + p.b * 0 });
  const r = tune(balance, simulate);
  assert.equal(r.after.loss, 0);
  assert.ok(r.after.values.a >= 5 && r.after.values.a <= 5.5);
  assert.equal(r.after.values.b, 5, 'tune:false 는 안 바뀜');
  assert.equal(lossOf({ x: 0.5 }, { x: { min: 0, max: 1 } }), 0);
});
