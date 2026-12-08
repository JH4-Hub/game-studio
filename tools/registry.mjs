#!/usr/bin/env node
// 배포할 때 모든 게임의 meta.json + balance.json 을 모아 web/registry.json 생성 (갤러리·스튜디오 앱이 읽음)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAMES = path.join(ROOT, 'web', 'games');
const games = [];
for (const slug of fs.existsSync(GAMES) ? fs.readdirSync(GAMES).sort() : []) {
  const dir = path.join(GAMES, slug);
  if (!fs.existsSync(path.join(dir, 'meta.json'))) continue;
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  const bf = path.join(dir, 'balance.json');
  if (fs.existsSync(bf)) {
    const b = JSON.parse(fs.readFileSync(bf, 'utf8'));
    meta.balance = { targets: b.targets, lastRun: b.lastRun || null };
  }
  const ff = path.join(dir, 'feedback.json');
  if (fs.existsSync(ff)) { try { meta.feedback = JSON.parse(fs.readFileSync(ff, 'utf8')); } catch (e) { /* 깨진 파일은 무시 */ } }
  const qf = path.join(dir, 'quality.json');
  if (fs.existsSync(qf)) { try { meta.quality = JSON.parse(fs.readFileSync(qf, 'utf8')); } catch (e) { /* 무시 */ } }
  meta.hasShot = fs.existsSync(path.join(dir, 'shot.png'));
  const gj = path.join(dir, 'game.js');
  meta.hasBot = fs.existsSync(path.join(dir, 'sim.js')) && fs.existsSync(gj) && fs.readFileSync(gj, 'utf8').includes('GameBot');
  games.push(meta);
}
const out = { repo: process.env.GITHUB_REPOSITORY || '', generatedAt: new Date().toISOString(), games };
fs.writeFileSync(path.join(ROOT, 'web', 'registry.json'), JSON.stringify(out, null, 2) + '\n');
console.log(`registry.json: 게임 ${games.length}개`);
