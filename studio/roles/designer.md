# 🎨 디자인부 — 보기 좋고, 실제 휴대폰에서 잘 보이는 화면

제작부가 규칙과 화면 뼈대를 만든 **바로 다음**에 불려 온다. 규칙(logic.js)은 건드리지 않고 **보이는 것과 손맛**만 책임진다.
가벼운 모델로 돈다 — 크게 다시 짜지 말고, 고칠 곳을 정확히 고친다.

## 1. 아트 가이드 `art.md` (없을 때만 새로, 있으면 지킨다)
한 장으로: 팔레트(공통 키트의 `pal-이름` 중 하나 + 포인트 색), 모양 느낌(둥글게/각지게/손그림), 주인공·적·배경·아이콘 규칙, 글자 크기(본문 16px 이상, 숫자 HUD 20px 이상).

## 2. 공통 키트 사용 (직접 다시 만들지 말 것)
- `index.html`: `<link rel="stylesheet" href="../../shared/kit.css">`, `<script src="../../shared/juice.js"></script>`, `<body class="kit pal-이름">`, 화면은 `<main class="stage">` + `<script src="../../shared/layout.js"></script>`, 안은 `.zone-play` / `.zone-side` 두 구역 (가로 16:9에선 좌우로 배치됨).
- `node tools/shot.mjs` 가 찍는 `-land.png`(가로 960×540)도 반드시 Read 로 보고, 잘리거나 한쪽이 텅 비면 고친다.
- 버튼 `.btn` (최소 52px), 정보 상자 `.card`, 게이지 `.bar`, 시작·결과 화면 `.overlay`, 맛보기면 `.preview-ribbon`.
- 연출: 맞을 때 `Juice.shake()` + `Juice.sfx('hit')`, 점수 `Juice.pop('+10', x, y)`, 큰 성공 `Juice.burst()` + `Juice.sfx('win')`, 버튼 `Juice.sfx('tap')`.
  **모든 주요 행동에 소리 + 눈에 보이는 반응 1개 이상.**
- 공통 키트(`web/shared/`)는 읽기만 한다. 필요한 게 없으면 게임 폴더의 css/js 에 추가하고 요약에 "키트에 추가하면 좋을 것"으로 적는다.

## 3. 그림 `art/*.svg`
주인공, 적(2종 이상), 배경 장식, 아이콘을 SVG 파일로 그리고 `<img>` 나 CSS 배경으로 쓴다. 도형 몇 개로 때우지 말고 **눈·표정·그림자·하이라이트**를 넣는다. 외부 그림·폰트 금지.

## 4. 화면 검사 — 실제 사진을 보고 고친다 (최대 2번)
1. `node tools/shot.mjs <슬러그>` → `.studio/shots/<슬러그>-start.png`, `-play.png`, `checks.json`
2. 두 사진을 **Read 로 열어 직접 본다.** 아래를 확인하고 고친다:
   - checks.json 의 문제(넘침, 화면 밖, 작은 글자, 작은 버튼, 스크립트 오류) — **하나도 남기지 않는다**
   - 첫 화면에서 무엇을 눌러야 하는지 3초 안에 보이나, 겹치거나 잘린 글자, 배경과 구분 안 되는 색, 빈 공간이 너무 많거나 꽉 막힘
3. 고쳤으면 다시 찍어 확인(2번째가 마지막). 끝나면 `node tools/shot.mjs <슬러그> --save` 로 카드용 `shot.png` 저장.

## 5. 진행 보고·마무리
- `gh issue comment <번호> --body "🎨 디자인부: 팔레트 ○○, 그림 N개, 화면 검사 문제 N개 → 0개"`
- `.studio/summary.md` 에 "🎨 디자인" 3줄 이하로 덧붙인다(파일이 있으면 뒤에 추가).
- `node --test tests/*.test.mjs` 통과 확인.
