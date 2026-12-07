#!/usr/bin/env node
// 게임 단계 기록 + 이슈 번호로 게임 찾기 (AI 비용 0원)
//   node tools/stage.mjs find <이슈번호>                 → 슬러그 출력 (없으면 빈 줄)
//   node tools/stage.mjs set <슬러그> <단계> <이슈번호> [메모]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAMES = path.join(ROOT, 'web', 'games');

export function findByIssue(issue) {
  if (!fs.existsSync(GAMES)) return '';
  for (const slug of fs.readdirSync(GAMES)) {
    const f = path.join(GAMES, slug, 'meta.json');
    if (fs.existsSync(f) && String(JSON.parse(fs.readFileSync(f, 'utf8')).issue) === String(issue)) return slug;
  }
  return '';
}

export function setStage(slug, stage, issue, note) {
  const f = path.join(GAMES, slug, 'meta.json');
  const meta = JSON.parse(fs.readFileSync(f, 'utf8'));
  meta.issue = Number(issue) || meta.issue || null;
  const last = (meta.history || []).at(-1);
  if (meta.stage !== stage || note) {
    meta.history = meta.history || [];
    meta.history.push({ date: new Date().toISOString().slice(0, 10), version: meta.version, stage, note: note || `${meta.stage} → ${stage}` });
  }
  if (last && last.stage === stage && !note) { /* 같은 단계 반복(보류)은 AI가 남긴 기록으로 충분 */ }
  meta.stage = stage;
  fs.writeFileSync(f, JSON.stringify(meta, null, 2) + '\n');
}

function main() {
  const [cmd, a, b, c, d] = process.argv.slice(2);
  if (cmd === 'find') console.log(findByIssue(a));
  else if (cmd === 'set') setStage(a, b, c, d);
  else { console.error('사용: stage.mjs find <이슈> | set <슬러그> <단계> <이슈> [메모]'); process.exit(2); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
