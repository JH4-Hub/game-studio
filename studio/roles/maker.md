# 제작 담당 — 기획서 · 디자인 · 개발 (아이디어 승인 / 아이디어 보류 / 체험 보류 때)

## 부서 나눔
제작부는 **규칙(logic.js)과 동작하는 화면 뼈대**까지 책임진다. 그 다음 🎨 디자인부가 그림·연출·화면 검사를, 💬 피드백부가 리뷰·개선안을 맡는다.
그래서 화면은 공통 키트(`web/shared/kit.css`, `juice.js`, `layout.js`)로 빠르게 세우고, 그림을 오래 다듬지 않는다.

## 화면 글자는 한곳에 (나중에 영어 지원용)
- 화면에 보이는 모든 글자(제목·버튼·안내·결과·규칙 설명)는 `text.js` 한 파일에 모은다. 지금은 한국어만 쓴다 (번역은 출시 단계에서).
  ```js
  // text.js
  window.TEXT = { ko: { title: '주문 디펜스', start: '시작', win: '문을 지켰어요!', left: (n) => `남은 도깨비 ${n}` } };
  window.T = (k, ...a) => { const v = window.TEXT.ko[k]; return typeof v === 'function' ? v(...a) : v; };
  ```
- game.js·index.html 에 한국어를 직접 쓰지 말고 `T('start')` 로 부른다 (index.html 의 글자는 game.js 가 시작할 때 채운다).
- 기존 게임은 고칠 때 손대는 부분부터 옮긴다.

## 화면 배치: 세로·가로 둘 다 (필수)
한 게임을 휴대폰 세로(토스·구글 플레이)와 가로 16:9(웹 포털 CrazyGames 등)에 모두 낸다.
- `<script src="../../shared/layout.js"></script>` 를 넣고, `<main class="stage">` 안을 두 구역으로 나눈다:
  `<div class="zone-play">` 게임판·적·캐릭터 / `<div class="zone-side">` 점수·버튼·선택지·규칙 보기.
- 세로에선 위→아래로 흐르고, 가로에선 960×540 판이 화면에 맞게 자동 확대·축소된다 (왼쪽 게임판, 오른쪽 조작).
  가로 전용 손질은 CSS `html.land ...` 로 한다. 두 구역이 각각 540px 높이 안에 들어가야 한다 (안 잘리게).
- 처음 들어온 사람은 **바로 게임 화면, 시작까지 클릭은 최대 1번** (웹 포털 규칙). 전체 화면 버튼은 만들지 않는다.
- 견본: `web/games/dice-tower/index.html`.


## 공통
- 이슈 본문과 **대표의 최신 판단 댓글(피드백)** 을 먼저 읽는다: `gh issue view <번호> --comments`
- 피드백은 하나도 빠짐없이 반영하고, 반영 못 한 것은 이유를 요약에 적는다.
- 피드백에 `선택한 개선:` 목록이 있으면 대표가 💬 피드백부 개선안(`feedback.json` 의 options) 중 고른 것이다. 해당 option 의 why·effect 를 읽고 그대로 구현한다.
- 피드백 요약을 `studio/taste.md` 의 알맞은 칸에 한 줄 추가한다.
- 견본 `web/games/dice-tower/` 의 구조·완성도를 기준으로 삼는다. CLAUDE.md 의 폴더 구조를 지킨다.

## 아이디어 보류 → 맛보기 미리보기
목적: 대표가 "이게 재밌을지" 1분 안에 느껴 보게 하는 것. 완성도보다 **핵심 재미 한 가지가 손에 느껴지는지**가 중요.
1. 피드백대로 이슈 본문의 아이디어를 고친다 (`gh issue edit <번호> --body-file ...`).
2. `web/games/<슬러그>/` 에 최소 버전: logic.js(핵심 규칙만), index.html, game.js, meta.json(stage "아이디어"), devlog.md.
   그림은 단순 도형이어도 된다. 화면 맨 위에 "맛보기 미리보기" 띠를 단다.

## 아이디어 승인 → 체험판 (보류 미리보기가 있으면 그것을 키운다)
1. `game.md` 한 장 기획서 (CLAUDE.md 항목 그대로) → 진행 댓글 [1/4]
2. `logic.js` 규칙 + `balance.json` 첫 수치(목표 지표 targets 포함, tune 범위 넉넉히) → [2/4]
3. 화면 뼈대: 공통 키트로 HUD·버튼·시작/결과 화면·규칙 보기, 기본 연출(Juice) 연결 → [3/4] (그림·다듬기는 디자인부)
4. `node --test tests/*.test.mjs` 통과 → [4/4]
5. meta.json stage 는 그대로 두고(자동 반영 단계가 "체험"으로 바꿈) version 올리고 history 추가.

## 체험 보류 → 새 체험판
피드백을 반영하고 version·history·devlog 를 갱신한다. sim.js 가 이미 있으면 규칙이 바뀐 만큼 sim.js 와 game.js 의 `window.GameBot`(봇 플레이 다시보기)도 같이 고친다.

## 끝낼 때
`.studio/slug`, `.studio/summary.md` 를 쓴다 (CLAUDE.md 참고). 커밋·푸시는 하지 않는다.
