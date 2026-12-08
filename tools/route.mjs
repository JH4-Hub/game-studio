#!/usr/bin/env node
// 대표의 판단(승인/보류/기각) + 지금 단계 → AI가 할 일. (AI 비용 0원, 순수 규칙)
// 워크플로에서: BODY(댓글), LABELS(JSON 배열) 환경변수 → GITHUB_OUTPUT 형식 출력 + .studio/feedback.md
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const STAGES = ['아이디어', '체험', '밸런스', '퀄리티', '완성', '보관', '정비', '해결'];

// [단계][판단] = { role, mode, next, action, say }
const TABLE = {
  아이디어: {
    승인: { role: 'maker', mode: '아이디어 승인', next: '체험', action: 'build', say: '제작을 시작해요. 기획서 → 규칙 → 화면·그림·소리 → 테스트 순서로 진행하고, 체험판이 나오면 알려 드려요.' },
    보류: { role: 'maker', mode: '아이디어 보류', next: '아이디어', action: 'build', say: '피드백대로 아이디어를 고치고, 바로 해 볼 수 있는 맛보기 미리보기를 만들어요.' },
    기각: { role: '', mode: '', next: '보관', action: 'reject-idea', say: '이 아이디어는 보관하고, 취향 메모에 남긴 뒤 새 아이디어를 하나 가져올게요.' },
  },
  체험: {
    승인: { role: 'balancer', mode: '체험 승인', next: '밸런스', action: 'build', say: '봇을 만들어 수천 판 돌리고, 목표에 맞게 수치를 자동으로 조절해요.' },
    보류: { role: 'maker', mode: '체험 보류', next: '체험', action: 'build', say: '피드백을 반영한 새 체험판을 만들어요.' },
    기각: { role: '', mode: '', next: '보관', action: 'archive', say: '이 게임은 보관해요. 폴더와 기록은 남겨 둬요.' },
  },
  밸런스: {
    승인: { role: 'polisher', mode: '밸런스 승인', next: '퀄리티', action: 'build', say: '퀄리티 단계로 넘어가요. 첫 화면·첫 판 안내·손맛·소리·끝 화면·기록을 다듬고, 품질 점검표로 확인해요.' },
    보류: { role: 'balancer', mode: '밸런스 보류', next: '밸런스', action: 'build', say: '말씀을 목표 지표로 옮기고 봇을 다시 돌려 수치를 맞춰요.' },
    기각: { role: '', mode: '', next: '보관', action: 'archive', say: '이 게임은 보관해요.' },
  },
  퀄리티: {
    승인: { role: '', mode: '', next: '완성', action: 'finish', say: '완성으로 표시하고 갤러리에 공개해요. 🎉' },
    보류: { role: 'polisher', mode: '퀄리티 보류', next: '퀄리티', action: 'build', say: '피드백대로 더 다듬고 품질 점검표를 다시 돌려요.' },
    기각: { role: '', mode: '', next: '보관', action: 'archive', say: '이 게임은 보관해요.' },
  },
  완성: {
    승인: { role: '', mode: '', next: '완성', action: 'none', say: '이미 완성된 게임이에요.' },
    보류: { role: 'balancer', mode: '완성 보류', next: '밸런스', action: 'build', say: '밸런스 단계로 돌아가 피드백대로 다시 손봐요.' },
    기각: { role: '', mode: '', next: '보관', action: 'archive', say: '갤러리에서 내리고 보관해요.' },
  },
  정비: {
    승인: { role: 'fixer', mode: '정비 승인', next: '해결', action: 'fix', say: '승인하신 계획대로 고쳐요. 테스트를 통과해야만 반영해요.' },
    보류: { role: 'doctor', mode: '정비 보류', next: '정비', action: 'replan', say: '피드백대로 원인과 수정 계획을 다시 세워요.' },
    기각: { role: '', mode: '', next: '보관', action: 'close', say: '이 정비 건은 고치지 않고 닫을게요.' },
  },
  해결: {
    승인: { role: '', mode: '', next: '해결', action: 'none', say: '이미 해결된 정비 건이에요.' },
    보류: { role: 'doctor', mode: '정비 보류', next: '정비', action: 'replan', say: '다시 열어서 원인과 수정 계획을 다시 세워요.' },
    기각: { role: '', mode: '', next: '해결', action: 'none', say: '이미 해결된 정비 건이에요.' },
  },
  보관: {
    승인: { role: '', mode: '', next: '보관', action: 'none', say: '보관된 게임이에요. 다시 살리려면 "/보류 다시 만들어 줘"라고 남겨 주세요.' },
    보류: { role: 'maker', mode: '체험 보류', next: '체험', action: 'build', say: '보관된 게임을 다시 꺼내 피드백대로 새 체험판을 만들어요.' },
    기각: { role: '', mode: '', next: '보관', action: 'none', say: '이미 보관된 게임이에요.' },
  },
};

export function parseDecision(body) {
  const m = String(body || '').trim().match(/^\/(승인|보류|기각)\s*([\s\S]*)$/);
  if (!m) return null;
  return { decision: m[1], feedback: m[2].trim() };
}

export function stageOf(labels) {
  for (const l of labels || []) {
    const name = typeof l === 'string' ? l : l.name;
    if (name && name.startsWith('단계:') && STAGES.includes(name.slice(3))) return name.slice(3);
  }
  return '아이디어';
}

export function route(body, labels) {
  const d = parseDecision(body);
  if (!d) return null;
  const stage = stageOf(labels);
  return { ...d, stage, ...TABLE[stage][d.decision] };
}

function main() {
  const labels = JSON.parse(process.env.LABELS || '[]');
  const r = route(process.env.BODY, labels);
  if (!r) { console.log('action=none'); return; }
  fs.mkdirSync('.studio', { recursive: true });
  fs.writeFileSync('.studio/feedback.md',
    `# 대표 판단: ${r.decision} (단계: ${r.stage})\n\n${r.feedback || '(피드백 없음)'}\n`);
  for (const k of ['decision', 'stage', 'role', 'mode', 'next', 'action'])
    console.log(`${k}=${r[k]}`);
  console.log(`say=${r.say}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
