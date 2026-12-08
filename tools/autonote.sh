#!/usr/bin/env bash
# 🤖 자동 개발 소식을 web/ideas/autopilot.json 에 남기고 사이트에 반영 (앱 맨 위에 표시됨)
# RANK_FILE=경로 를 주면 추천 점수(web/ideas/rank.json)도 같이 올림
# 사용: tools/autonote.sh <상태: 시작|진행|쉼|멈춤|끝|실패|정리> "<한 줄 이유>" [이슈번호]
# 작업 폴더를 건드리지 않게 따로 꺼낸 main 에서 이 파일 하나만 고쳐 올림
set -u
state="$1"; msg="$2"; issue="${3:-}"
git remote set-url origin "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
w=/tmp/autonote; f=web/ideas/autopilot.json
for i in 1 2 3; do
  rm -rf "$w"; git worktree prune
  git fetch -q origin main && git worktree add -q --detach "$w" origin/main || { sleep 5; continue; }
  ( cd "$w"
    git config user.name "ai-studio[bot]"
    git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
    mkdir -p web/ideas
    node -e '
      const fs=require("fs"),[f,state,msg,issue]=process.argv.slice(1);
      let d; try{d=JSON.parse(fs.readFileSync(f,"utf8"));}catch{d={log:[]};}
      const e={at:new Date().toISOString(),state,msg};
      if(/^[0-9]+$/.test(issue))e.issue=Number(issue);
      d.log=[e,...(d.log||[])].slice(0,15); d.last=e;
      fs.writeFileSync(f,JSON.stringify(d,null,1)+"\n");' "$f" "$state" "$msg" "$issue"
    if [ -n "${RANK_FILE:-}" ] && [ -f "$RANK_FILE" ]; then cp "$RANK_FILE" web/ideas/rank.json; git add web/ideas/rank.json; fi
    git add "$f" && git commit -q -m "🤖 자동 개발 소식: $state" && git push -q origin HEAD:main
  ) && { gh workflow run deploy.yml >/dev/null 2>&1 || true; rm -rf "$w"; git worktree prune; exit 0; }
  sleep $((i * 5))
done
echo "소식 저장 실패 (작업에는 영향 없음)"
