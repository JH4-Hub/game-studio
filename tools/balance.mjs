#!/usr/bin/env node
// 자동 밸런스 도구 — AI 비용 0원.
// 게임의 sim.js 로 수천 판을 자동 플레이해 보고, balance.json 의 targets(목표 범위)에
// 들어올 때까지 tune:true 인 수치를 조금씩 바꿔 본다.
//
// 사용:  node tools/balance.mjs <게임-슬러그>          → 현재 상태만 보고
//        node tools/balance.mjs <게임-슬러그> --write  → 수치 조절 후 balance.json 저장
//        node tools/balance.mjs <게임-슬러그> --check  → 목표 밖이면 실패(exit 1)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function lossOf(metrics, targets) {
  let loss = 0;
  for (const [k, t] of Object.entries(targets)) {
    const v = metrics[k];
    if (typeof v !== 'number' || Number.isNaN(v)) throw new Error(`sim.js 결과에 숫자 지표 '${k}' 가 없음`);
    const w = (t.max - t.min) || 1;
    if (v < t.min) loss += (t.min - v) / w;
    else if (v > t.max) loss += (v - t.max) / w;
  }
  return loss;
}

const roundTo = (v, step) => {
  const dec = (String(step).split('.')[1] || '').length;
  return +(Math.round(v / step) * step).toFixed(dec);
};

// balance: balance.json 내용, simulate: (params, simOpts) => metrics
export function tune(balance, simulate, { maxRounds = 40 } = {}) {
  const values = Object.fromEntries(Object.entries(balance.params).map(([k, v]) => [k, v.value]));
  const evalAt = (vals) => {
    const metrics = simulate({ ...vals, ...(balance.fixed || {}) }, balance.sim || {});
    return { metrics, loss: lossOf(metrics, balance.targets) };
  };
  let best = { values, ...evalAt(values) };
  const start = best;
  let seed = 12345;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const keys = Object.keys(balance.params).filter((k) => balance.params[k].tune !== false);
  for (let round = 0; round < maxRounds && best.loss > 0; round++) {
    let improved = false;
    for (const k of keys) {
      const { min, max, step } = balance.params[k];
      let cand = null;
      for (const mul of [1, -1, 2, -2, 4, -4]) {
        const v = roundTo(best.values[k] + mul * step, step);
        if (v < min || v > max || v === best.values[k]) continue;
        const vals = { ...best.values, [k]: v };
        const r = evalAt(vals);
        if (r.loss < (cand ? cand.loss : best.loss) - 1e-9) cand = { values: vals, ...r };
      }
      if (cand) { best = cand; improved = true; if (best.loss === 0) break; }
    }
    if (!improved) {
      // 한 개씩 바꿔서는 더 나아지지 않을 때: 여러 수치를 한꺼번에 흔들어 본다 (같은 씨앗 → 매번 같은 결과)
      let cand = null;
      for (let t = 0; t < 150; t++) {
        const vals = { ...best.values };
        for (const k of keys) {
          if (rand() < 0.5) continue;
          const { min, max, step } = balance.params[k];
          const v = roundTo(vals[k] + (Math.floor(rand() * 7) - 3) * step, step);
          vals[k] = Math.min(max, Math.max(min, v));
        }
        const r = evalAt(vals);
        if (r.loss < (cand ? cand.loss : best.loss) - 1e-9) cand = { values: vals, ...r };
      }
      if (!cand) break;
      best = cand;
    }
  }
  const changes = Object.keys(values)
    .filter((k) => best.values[k] !== values[k])
    .map((k) => ({ param: k, from: values[k], to: best.values[k] }));
  return { before: start, after: best, changes };
}

export function report(slug, balance, result) {
  const fmt = (v) => (Array.isArray(v) ? v.join(' / ') : typeof v === 'number' ? +v.toFixed(3) : v);
  const lines = [`### 밸런스 리포트: ${slug}`, '', '| 지표 | 목표 | 조절 전 | 조절 후 |', '|---|---|---|---|'];
  for (const [k, t] of Object.entries(balance.targets)) {
    const ok = lossOf({ [k]: result.after.metrics[k] }, { [k]: t }) === 0 ? '✅' : '❌';
    lines.push(`| ${k} | ${t.min} ~ ${t.max} | ${fmt(result.before.metrics[k])} | ${fmt(result.after.metrics[k])} ${ok} |`);
  }
  lines.push('', result.changes.length
    ? '바뀐 수치: ' + result.changes.map((c) => `${c.param} ${c.from} → ${c.to}`).join(', ')
    : '바뀐 수치: 없음');
  if (result.after.loss > 0) lines.push('', `⚠️ 목표를 다 맞추지 못함 (오차 ${result.after.loss.toFixed(3)}). 목표 범위나 수치 min/max 를 다시 봐야 함.`);
  return lines.join('\n');
}

function main() {
  const [slug, flag] = process.argv.slice(2);
  if (!slug) { console.error('사용: node tools/balance.mjs <게임-슬러그> [--write|--check]'); process.exit(2); }
  const dir = path.join(ROOT, 'web', 'games', slug);
  const file = path.join(dir, 'balance.json');
  const balance = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { simulate } = require(path.join(dir, 'sim.js'));
  if (flag === '--check') {
    const m = simulate({ ...Object.fromEntries(Object.entries(balance.params).map(([k, v]) => [k, v.value])), ...balance.fixed }, balance.sim || {});
    const loss = lossOf(m, balance.targets);
    console.log(JSON.stringify(m), loss === 0 ? '→ 목표 안 ✅' : `→ 목표 밖 ❌ (오차 ${loss.toFixed(3)})`);
    process.exit(loss === 0 ? 0 : 1);
  }
  const result = flag === '--write' ? tune(balance, simulate) : tune(balance, simulate, { maxRounds: 0 });
  const md = report(slug, balance, result);
  console.log(md);
  if (flag === '--write') {
    for (const c of result.changes) balance.params[c.param].value = c.to;
    balance.lastRun = {
      date: new Date().toISOString().slice(0, 10),
      loss: +result.after.loss.toFixed(4),
      metrics: result.after.metrics,
      changes: result.changes,
    };
    fs.writeFileSync(file, JSON.stringify(balance, null, 2) + '\n');
    console.log(`\n저장함: web/games/${slug}/balance.json`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
