#!/usr/bin/env bash
# 정비(승인된 수정)를 점검하고 main에 반영 (AI 비용 0원)
#   tools/ship-fix.sh <이슈번호>
# - 워크플로 파일(.github/)은 자동 실행 권한으로 고칠 수 없어서, 바뀌었으면 되돌리고 요약에 남김
# - 테스트를 통과해야 반영
set -euo pipefail
# AI 단계가 git 주소를 자기 임시 열쇠로 바꿔 두고 끝나면서 열쇠가 만료됨 → 원래 주소로 되돌림
[ -n "${GITHUB_ACTIONS:-}" ] && git remote set-url origin "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
ISSUE="$1"

if [ -n "$(git status --porcelain -- .github)" ]; then
  git diff -- .github > .studio/workflow.diff || true
  git checkout -q -- .github 2>/dev/null || true
  git clean -fdq -- .github
  {
    echo
    echo "⚠️ **워크플로 파일 수정은 자동으로 반영할 수 없어요** (GitHub 보안 규칙)."
    echo "Claude 대화창에 이 이슈 링크를 주고 \"정비 #$ISSUE 의 워크플로 수정 반영해 줘\"라고 하면 반영해 드려요."
    echo
    echo '<details><summary>바꾸려던 내용</summary>'
    echo
    echo '```diff'
    head -c 20000 .studio/workflow.diff
    echo '```'
    echo '</details>'
  } >> .studio/summary.md
fi

node --test tests/*.test.mjs
for g in web/games/*/; do
  s="$(basename "$g")"
  if [ -f "$g/sim.js" ] && ! grep -q '"stage": "보관"' "$g/meta.json"; then node tools/balance.mjs "$s" --check; fi
done

git add -A
if git diff --cached --quiet; then echo "바뀐 파일 없음"; exit 0; fi
git commit -q -m "[정비] #$ISSUE 수정 반영"
pushed=0
for i in 1 2 3; do
  if git pull -q --rebase origin main && git push -q origin HEAD:main; then pushed=1; break; fi
  sleep $((i * 5))
done
[ "$pushed" = 1 ] || { echo "❌ 저장소에 올리지 못함 (push 실패)"; exit 1; }
echo "✅ 정비 반영"
