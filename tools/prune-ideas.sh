#!/usr/bin/env bash
# 🧹 점수가 낮은 아이디어(60점 미만)를 바로 보관함으로 정리
# 사용: tools/prune-ideas.sh .studio/rank.json   → 마지막 줄에 "개수|#번호 점수점, ..." 출력
# 대표가 보류해서 맛보기까지 만든 아이디어(게임 폴더가 있음)는 건드리지 않음
set -u
f="$1"; cut="${PRUNE_BELOW:-60}"; n=0; list=""
[ -f "$f" ] || { echo "0|"; exit 0; }
while IFS=$'\t' read -r num score reason; do
  [[ "$num" =~ ^[0-9]+$ ]] || continue
  info="$(gh issue view "$num" --json state,labels --jq '[.state, ([.labels[].name]|join(","))] | join(" ")' 2>/dev/null)" || continue
  case "$info" in OPEN*단계:아이디어*) ;; *) continue ;; esac
  case "$info" in *작업중*|*자동개발*) continue ;; esac
  [ -n "$(node tools/stage.mjs find "$num")" ] && continue
  gh issue comment "$num" --body "🧹 자동 정리 — 점수 ${score}점 (${cut}점 미만)
이유: ${reason}
마음이 바뀌면 앱의 전체 탭 → 보관에서 보류로 다시 꺼낼 수 있어요." >/dev/null
  gh issue edit "$num" --remove-label "단계:아이디어" --add-label "단계:보관" >/dev/null
  gh issue close "$num" >/dev/null
  n=$((n + 1)); list="${list:+$list, }#$num ${score}점"
done < <(jq -r --argjson cut "$cut" '.ranks[] | select(.score < $cut) | [.issue, .score, .reason] | @tsv' "$f")
echo "$n|$list"
