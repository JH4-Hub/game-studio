# AI 게임 스튜디오

AI가 아이디어 → 기획 → 디자인 → 개발 → 밸런스까지 만들고, **대표(정훈 님)는 버튼으로 승인 / 보류 / 기각** 만 하는 게임 제작 시스템입니다.
간단한 장르의 웹 게임을 빠르게 여러 개 만들어 보고, 재미있는 것만 끝까지 다듬습니다. 재미 판단은 사람이 합니다.

- 판단은 **스튜디오 앱**(웹 페이지)에서 버튼으로: https://jh4-hub.github.io/game-studio/studio/
- 처음 보기만 하려면 데모 화면: https://jh4-hub.github.io/game-studio/studio/?demo
- 완성된 게임 모음(갤러리): https://jh4-hub.github.io/game-studio/

## 게임 하나가 지나가는 길
```
아이디어 요청 (개수 · 꼭 넣을 키워드 · 뺄 것)
 → ① 아이디어   승인: 제작 시작 / 보류: 고쳐서 맛보기 미리보기 / 기각: 보관 + 새 아이디어
 → ② 제작       🛠 제작부: 기획서 → 규칙 → 화면 뼈대 → 테스트
                🎨 디자인부: 그림·연출 → 실제 화면 사진을 찍어 보고 2번까지 고침
                💬 피드백부: 가상 플레이어 3명 리뷰 + 개선안 선택칸 (체험판일 때)
 → ③ 체험       직접 해 보고   승인: 밸런스로 / 보류(+개선안 체크): 반영한 새 체험판 / 기각: 보관
 → ④ 밸런스     봇이 수천 판 → 목표 지표에 맞게 수치 자동 조절
                직접 해 보고   승인: 퀄리티로 / 보류("더 쉽게" 등): 목표 고쳐 봇 다시 / 기각: 보관
 → ⑤ 퀄리티     ✨ 퀄리티부가 첫 화면·안내·손맛·소리·끝 화면·기록을 다듬고, 무료 점검표로 확인
                직접 해 보고   승인: 완성 / 보류: 더 다듬기 / 기각: 보관
 → ⑥ 완성       갤러리 공개 → 반응 좋으면 출시 후보
```
자세한 표: [studio/pipeline.md](studio/pipeline.md) · 부서별 하는 일: [studio/departments.md](studio/departments.md)

## 안에 들어 있는 것
```
game-studio/
├─ CLAUDE.md                 ← AI 직원 공통 규칙 (모방 금지, 자기 폴더만 수정 등)
├─ studio/
│  ├─ pipeline.md            ← 단계 × 판단 표
│  ├─ taste.md               ← 대표 취향 메모 (피드백·기각이 자동으로 쌓임 → 다음 아이디어에 반영)
│  ├─ market.md              ← 시장 메모: 지금 잘 되는 게임의 재미 패턴 10가지 (기획부·순위 담당이 읽음)
│  ├─ departments.md         ← 부서별 하는 일 표
│  └─ roles/                 ← 기획 / 제작 / 디자인 / 피드백 / 밸런스 / 정비 업무 지침
├─ tools/
│  ├─ balance.mjs            ← 봇 자동 밸런스 (AI 비용 0원)
│  ├─ route.mjs              ← 승인·보류·기각 + 지금 단계 → 다음 할 일
│  ├─ quality.mjs            ← 품질 점검표: 휴대폰 세로·가로 16:9·컴퓨터 화면, 오류, 저장, 소리 끄기 등 12항목 (AI 비용 0원)
│  ├─ shot.mjs               ← 게임 화면 사진 + 글자 크기·버튼 크기·화면 밖 검사 (AI 비용 0원)
│  ├─ ship.sh                ← 점검(자기 폴더만 고쳤나, 테스트 통과했나) 후 사이트 반영
│  └─ stage.mjs, registry.mjs, labels.sh
├─ .github/workflows/
│  ├─ ideas.yml              ← 아이디어 요청 버튼 → 기획 담당
│  ├─ studio.yml             ← 승인/보류/기각 버튼 → 단계에 맞는 AI 담당
│  └─ deploy.yml             ← 사이트 자동 배포 (AI 비용 0원)
├─ web/                      ← 실제 사이트 (GitHub Pages)
│  ├─ index.html             ← 갤러리
│  ├─ studio/                ← 스튜디오 앱
│  ├─ shared/                ← 모든 게임 공통 키트 (색 테마, 버튼, 효과음, 세로·가로 자동 배치, 봇 보기)
│  └─ games/dice-tower/      ← 견본 게임 '주사위 탑' (밸런스 단계까지 완료된 예시)
└─ tests/                    ← node --test tests/*.test.mjs
```

## 모방을 막는 장치
- 장르·메커니즘 차용은 허용, 이름·캐릭터·그림·음악·레벨·고유 규칙 조합은 금지 (CLAUDE.md 1번)
- 모든 아이디어에 **닮은 기존 게임 / 다른 점** 을 숨기지 않고 적음 → 앱 카드에 그대로 보임. "테마만 다름"이면 기획 단계에서 탈락
- 그림·소리는 전부 코드로 새로 만듦 (외부 이미지·음원·라이브러리 금지 — 테스트가 검사)
- 100% 보장은 아니므로, 스팀에 올리기 전에는 비슷한 게임 검색 점검을 따로 한 번 더 할 것

## 안전장치
- AI는 **자기 게임 폴더만** 고칠 수 있음. 다른 파일을 건드리면 `ship.sh` 가 반영을 거부하고 "실패" 댓글을 남김
- 테스트(밸런스 목표 포함) 통과해야만 사이트에 반영. 모든 변경은 GitHub 기록에 남아 언제든 되돌릴 수 있음
- 저장소 주인의 판단만 받음 (다른 사람이 댓글로 /승인 해도 무시)

---

## 처음 설정 (한 번, 30~40분)

GitHub를 처음 쓰셔도 됩니다. **1~2번만 하시면 3번은 Claude가 대신 할 수 있어요.**

### 1. GitHub 가입
https://github.com/signup 에서 가입 (무료).

### 2. Claude에 GitHub 연결
https://claude.ai/connect-github 에서 연결 → Claude에게 "game-studio 저장소 만들어서 올려 줘"라고 말하기.
(Claude가 저장소를 만들고 파일을 올립니다. Claude는 비공개 저장소만 만들 수 있어서, 다음 단계에서 공개로 한 번 바꿔야 합니다.)

> 직접 하고 싶으면: GitHub 오른쪽 위 **+ → New repository** → 이름 `game-studio`, **Public** → Create.
> 그다음 **GitHub Desktop**(https://desktop.github.com)으로 이 폴더를 올리기.

### 3. 저장소 설정 (저장소 화면 → Settings)
1. **General → 맨 아래 Danger Zone → Change visibility → Public**
   (무료 GitHub Pages·무료 Actions 시간 때문. 코드가 공개되지만 비밀값은 코드에 없습니다)
2. **Pages → Source: GitHub Actions**
3. **Actions → General → Workflow permissions: Read and write** 선택 후 Save
4. https://github.com/apps/claude 에서 **Install** → 이 저장소 선택

### 4. AI 직원 출근시키기 (Claude 연결 열쇠)
1. PC에서 Claude Code를 실행해 `claude setup-token` 입력 → 나온 긴 토큰 복사
   (Claude 구독 사용량에서 차감됩니다. 구독 대신 API 키를 쓰려면 Claude Console에서 키를 만들고,
   워크플로 파일의 `claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}` 을
   `anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}` 로 바꾸기)
2. 저장소 **Settings → Secrets and variables → Actions → New repository secret**
   이름 `CLAUDE_CODE_OAUTH_TOKEN`, 값 = 1번 토큰

### 5. 사이트 켜기
저장소 **Actions 탭 → 배포 → Run workflow**. 1~2분 뒤 `https://내아이디.github.io/game-studio/` 가 열리면 성공.

### 6. 스튜디오 앱 연결 (휴대폰에서도 같은 방법)
1. https://github.com/settings/personal-access-tokens/new 에서 토큰 만들기
   - Repository access: **Only select repositories → game-studio**
   - Permissions → Repository permissions: **Issues: Read and write**, **Actions: Read and write**
   - Generate token → 복사
2. `https://내아이디.github.io/game-studio/studio/` → **설정** 탭 → 저장소 `내아이디/game-studio`, 토큰 붙여넣기 → 저장
3. **아이디어 요청** 탭 → 개수·키워드 골라 보내기 → 3~5분 뒤 **할 일** 탭에 아이디어가 올라오면 끝!

## 비용
- 사이트·배포·점검·봇 밸런스: **0원**
- 4시간마다 아이디어 5개씩 자동으로 와요 (판단 대기가 10개가 되면 쉬고, 10개를 넘지 않게만 만듦). GitHub 예약 실행이 빠지면 스튜디오 앱을 열 때 대신 요청해요
- 판단 안 한 아이디어가 6개 이상이면 AI가 추천 순위를 매겨 할 일 탭이 추천순으로 정렬돼요
- 🤖 자동 개발: 매일 1개 게임을 AI가 고르고 8번 다듬어요 → 하루에 보류 버튼 약 9번어치 AI 사용 (라운드 사이 1시간 쉼). 끄려면 `autopilot.yml` 의 schedule 줄 앞에 # 
- 디자인부·피드백부는 가벼운 모델(Haiku)을 쓰고, 화면 사진·검사는 무료 도구라 게임 한 번 만들 때 사용량이 약 1.3배 정도 늘어요 (추정)
- AI 사용: 아이디어 요청 1회, 그리고 승인·보류 버튼 1회마다 AI 작업 1회 (기각·최종 승인은 AI를 안 씀)
  구독 토큰이면 구독 사용량에서 차감. 처음 한 달은 사용량 화면을 꼭 확인하세요.
- GitHub는 공개 저장소에 60일 동안 활동이 없으면 예약 실행을 멈춥니다(아이디어 정기 요청을 켰을 때만 해당).

## 내 PC에서 보기
```
cd web && python -m http.server 8000      → http://localhost:8000/studio/?demo
node --test tests/*.test.mjs              (저장소 맨 위 폴더에서)
node tools/balance.mjs dice-tower         (봇 밸런스 리포트)
```
