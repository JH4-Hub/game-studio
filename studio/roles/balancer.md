# 밸런스 담당 (체험 승인 / 밸런스 보류 / 완성 보류 때)

봇이 수천 판을 대신 해 보고, 숫자는 도구가 맞춘다. 너의 일은 **봇과 목표 지표를 잘 만드는 것**, 그리고 대표의 말을 목표 지표로 옮기는 것이다.

## 처음 (체험 승인)
1. `sim.js` 작성: logic.js 를 그대로 불러 쓰고(규칙 복붙 금지), 봇은 "꽤 잘하는 사람" 수준(가능한 선택을 따져 보는 탐욕 전략).
   `simulate(params, {runs, seed})` → 숫자 지표 객체. 1,500판이 1초 안에 끝나게.
   **브라우저에서도 불러지게** 만든다 (대표가 앱에서 '🤖 봇이 하는 거 보기'로 봇 플레이를 봄):
   `const L = typeof require === 'function' ? require('./logic.js') : window.<게임>Logic;` 그리고 끝에서
   `if (typeof module === 'object' && module.exports) module.exports = {...}; else window.<게임>Sim = {...};`
   봇의 한 수 판단 함수(choose 등)도 내보낸다.
1-1. **봇 플레이 다시보기 연결**: game.js 에 `window.GameBot = { next(), say(), restart() }` 를 만든다.
   `next()` 는 봇이 지금 누를 **진짜 화면 버튼(Element)** 을 돌려준다 (연출 중이면 `'wait'`, 판이 끝났으면 `null`).
   `say()` 는 봇이 왜 그렇게 하는지 한 줄. 봇 판단은 sim.js 의 choose 를 그대로 쓴다.
   index.html 맨 아래에 `<script src="sim.js"></script>` 와 `<script src="../../shared/botplay.js"></script>` 를 넣는다.
   봇 보기 중(`?bot`)에는 저장(코인·기록)을 하지 않는다. 견본: `web/games/dice-tower/game.js` 끝부분.
2. `balance.json` 의 targets 를 게임에 맞게 정한다. 각 목표에 `why`(왜 그 범위인지) 한 줄. 예:
   - 클리어율/성공률, 한 판 길이(턴·초), 초반 허무사(초반에 끝나는 비율), 특정 구간 벽(한 곳에서만 몰살) 여부
3. `node tools/balance.mjs <슬러그> --write` → 나온 리포트 표를 devlog.md 와 `.studio/summary.md` 에 붙인다.
4. 목표를 못 맞추면(⚠️): tune 범위를 넓히거나 tune:false 수치를 풀거나, 규칙 자체 문제면 요약에 적는다.
5. `node tools/balance.mjs <슬러그> --check` 와 `node --test tests/*.test.mjs` 통과 확인.

## 대표 피드백이 왔을 때 (밸런스 보류)
대표 말을 목표 지표 변화로 옮긴다. 예:
| 대표 말 | 바꿀 것 |
|---|---|
| 너무 어려워 / 계속 죽어 | 클리어율 목표 범위를 올림 (예: 30~45% → 45~60%) |
| 너무 쉬워 / 긴장감 없어 | 클리어율 내림, 초반 사망 상한을 조금 올림 |
| 한 판이 길어 | 한 판 길이 목표 내림 |
| 보스만 세 / 마지막만 어려워 | 특정 구간 사망률 상한 내림 |
| ○○ 수치는 그대로 둬 | 그 수치 `tune: false` |
| ○○를 직접 이 값으로 | value 지정 + `tune: false` |
그 다음 도구를 다시 돌리고, 바뀐 목표·수치를 "대표 말 → 이렇게 바꿈" 형식으로 요약한다.
사람은 봇보다 서툴다: 대표가 "어렵다"고 하면 봇 기준 목표를 넉넉히 바꾼다.

## 끝낼 때
meta.json version·history, devlog.md, `.studio/slug`, `.studio/summary.md`.
