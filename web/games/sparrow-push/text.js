// 화면에 보이는 모든 글자 (지금은 한국어만)
window.TEXT = { ko: {
  title: '참새 밀치기',
  moves: '남은 밀기',
  score: '점수',
  best: '최고',
  windIn: (n) => `바람까지 ${n}번`,
  windWarn: '💨 바람 예고! 이 줄이 한 칸 돌아가요',
  hint: '참새를 탭해 빈 칸 쪽으로 밀어요. 한 줄을 한 가지 색으로!',
  clear: (n) => (n > 1 ? `${n}줄 정리!` : '후드득!'),
  bonus: (n) => `+${n}번`,
  muteOn: '🔇', muteOff: '🔊',
  endTitle: '밀기 끝!',
  endText: (c, sc, best, isBest) => `${c}줄 정리 · ${sc}점${isBest ? ' · 🎉 새 최고 기록!' : ` (최고 ${best}점)`}`,
  again: '다시 하기',
  rulesTitle: '규칙 보기',
  rules: [
    '참새를 탭하면 가까운 빈 칸 쪽으로 한 칸 가고, 길을 막던 참새들도 줄줄이 밀려요. 줄 끝에서 밀리면 다음 줄 처음으로 넘어가요. (빈 칸이 양쪽으로 똑같이 가까우면 참새의 왼쪽/오른쪽을 탭한 쪽)',
    '한 줄의 참새가 모두 같은 색(4마리 이상)이면 날아가요! +100점, 밀기 +3번, 새 참새들이 빈 곳에 앉아요.',
    '밀기 횟수가 다 떨어지면 끝. 6번마다 바람이 불어 예고된 줄이 통째로 한 칸 돌아가요.',
  ],
  wireLabel: (n) => `전깃줄 ${n}`,
  legend: '색 무늬 (같은 무늬 = 같은 색)',
} };
window.T = (k, ...a) => { const v = window.TEXT.ko[k]; return typeof v === 'function' ? v(...a) : v; };
