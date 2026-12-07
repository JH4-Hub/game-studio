#!/usr/bin/env bash
# AI 작업 결과를 점검하고 main에 반영 (AI 비용 0원)
#   tools/ship.sh <이슈번호> <다음단계> [메모]
# 점검: ① 슬러그 형식 ② 자기 게임 폴더(+취향 메모) 밖 변경 없음 ③ 테스트 통과
set -euo pipefail
# AI 단계가 git 주소를 자기 임시 열쇠로 바꿔 두고 끝나면서 열쇠가 만료됨 → 원래 주소로 되돌림
[ -n "${GITHUB_ACTIONS:-}" ] && git remote set-url origin "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
ISSUE="$1"; NEXT="$2"; NOTE="${3:-}"

slug="$(tr -d ' \r\n' < .studio/slug 2>/dev/null || true)"
[ -n "$slug" ] || slug="$(node tools/stage.mjs find "$ISSUE")"
if ! [[ "$slug" =~ ^[a-z0-9][a-z0-9-]{1,40}$ ]]; then
  echo "❌ 게임 슬러그를 찾지 못함: '$slug'"; exit 1
fi
if [ ! -f "web/games/$slug/meta.json" ]; then
  echo "❌ web/games/$slug/meta.json 이 없음"; exit 1
fi

bad="$(git status --porcelain --untracked-files=all | sed 's/^...//; s/.* -> //' \
      | grep -v -E "^(web/games/$slug/|studio/taste\.md$|\.studio/)" || true)"
if [ -n "$bad" ]; then
  echo "❌ 게임 폴더 밖 파일을 고쳐서 반영하지 않음:"; echo "$bad"; exit 1
fi

node tools/stage.mjs set "$slug" "$NEXT" "$ISSUE" "$NOTE"
node --test tests/*.test.mjs
if [ -f "web/games/$slug/sim.js" ] && [ "$NEXT" != "보관" ]; then
  node tools/balance.mjs "$slug" --check
fi

echo "$slug" > .studio/slug
git add "web/games/$slug" studio/taste.md
if git diff --cached --quiet; then echo "바뀐 것 없음"; exit 0; fi
git commit -q -m "[$slug] $NEXT (#$ISSUE)"
pushed=0
for i in 1 2 3; do
  if git pull -q --rebase origin main && git push -q origin HEAD:main; then pushed=1; break; fi
  sleep $((i * 5))
done
[ "$pushed" = 1 ] || { echo "❌ 저장소에 올리지 못함 (push 실패)"; exit 1; }
echo "✅ 반영: $slug → $NEXT"
