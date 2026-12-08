#!/usr/bin/env bash
# 필요한 라벨이 없으면 만든다 (이미 있으면 그냥 넘어감)
for l in "단계:아이디어:fbca04" "단계:체험:1d76db" "단계:밸런스:5319e7" "단계:퀄리티:e99695" "단계:완성:0e8a16" "단계:보관:bfbfbf" "단계:정비:b60205" "단계:해결:0e8a16" "작업중:d93f0b" "자동개발:0052cc"; do
  name="${l%:*}"; color="${l##*:}"
  gh label create "$name" --color "$color" >/dev/null 2>&1 || true
done
