// AI 게임 스튜디오 앱 — GitHub를 몰라도 버튼으로 승인·보류·기각, 아이디어 요청, 진행 지켜보기
// 버튼 = 이슈에 "/승인 피드백" 댓글을 남기는 것. 실제 일은 GitHub Actions 의 AI 담당이 한다.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DEMO = new URLSearchParams(location.search).has('demo');
  const AUTO_IDEAS_PAUSED = true; // 앱을 열 때 아이디어를 대신 요청하는 기능 멈춤 (2026-12-26)
  const STAGES = ['정비', '아이디어', '체험', '밸런스', '퀄리티', '완성', '해결', '보관'];
  const STAGE_ICON = { 아이디어: '💡', 체험: '🎮', 밸런스: '⚖️', 퀄리티: '✨', 완성: '🎉', 보관: '📦', 정비: '🔧', 해결: '✅' };
  const BUTTON_HELP = {
    아이디어: '승인: 제작 시작 · 보류: 고쳐서 맛보기 미리보기 · 기각: 보관하고 새 아이디어',
    체험: '승인: 봇 밸런스 단계로 · 보류: 피드백 반영한 새 체험판 · 기각: 보관',
    밸런스: '승인: 퀄리티 단계로 (다듬기) · 보류: 목표 고쳐서 봇 다시 · 기각: 보관',
    퀄리티: '승인: 완성·공개 · 보류: 피드백대로 더 다듬기 · 기각: 보관',
    완성: '보류: 다시 손보기 · 기각: 갤러리에서 내리기',
    보관: '보류: 다시 꺼내 새 체험판',
    정비: '승인: 계획대로 고치고 반영 · 보류: 계획 다시 세우기 · 기각: 고치지 않고 닫기',
    해결: '보류: 다시 열어 계획 다시 세우기',
  };
  const QUICK = {
    아이디어: ['너무 흔해', '재미없어 보여', '조작이 복잡해', '더 단순하게', '좀 더 독특하게'],
    체험: ['조작이 헷갈려', '더 화려하게', '소리 줄여', '규칙 설명 부족', '목표가 안 보여'],
    밸런스: ['더 쉽게', '더 어렵게', '한 판 짧게', '후반이 너무 셈', '초반이 지루해'],
    퀄리티: ['첫 화면이 밋밋해', '손맛이 부족해', '소리가 별로야', '끝 화면이 아쉬워', '안내가 길어'],
    완성: ['더 쉽게', '더 어렵게'], 보관: ['다시 만들어 줘'],
    정비: ['더 간단한 방법으로', '원인을 다시 확인해 줘', '그냥 다시 시도해 줘'], 해결: ['또 고장났어'],
  };
  const KEYWORDS = ['증강', '해금', '로그라이트', '덱빌딩', '주사위', '퍼즐', '정렬 퍼즐', '흐름 퍼즐', '블록 놓기', '키우기', '타이쿤', '먹고 커지기', '물리 장난감', '틀린그림찾기', '오늘의 도전', '한 손 조작', '1분 한 판', '방치',
    '합성', '물리', '수집', '레벨업', '보스전', '무한 모드', '타워 디펜스', '리듬', '카드', '2인 대결', '하루 한 판'];

  const store = {
    get repo() { return localStorage.getItem('studio.repo') || ''; },
    get token() { return localStorage.getItem('studio.token') || ''; },
  };
  let registry = { repo: '', games: [] };
  let ranks = {}, auto = { log: [] };
  const openCards = new Set(JSON.parse(sessionStorage.getItem('studio.open') || '[]'));
  // 저장소의 최신 파일 (사이트 반영을 기다리지 않음). 토큰이 없으면 사이트 파일
  async function repoFile(path, fallback) {
    try {
      if (!store.token) throw 0;
      const r = await gh(`/repos/${repo()}/contents/${path}?ref=main`);
      return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.content.replace(/\n/g, '')), (ch) => ch.charCodeAt(0))));
    } catch (e) {
      return fetch('../' + path.replace(/^web\//, ''), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : fallback)).catch(() => fallback);
    }
  }
  let issues = [];
  let tab = 'todo', todoFilter = '전체';
  let count = 3;
  const picked = new Set();
  const commentsCache = {};

  // ---------- GitHub API ----------
  async function gh(path, opts = {}) {
    if (DEMO) return demoApi(path, opts);
    const headers = { Accept: 'application/vnd.github+json' };
    if (store.token) headers.Authorization = 'Bearer ' + store.token;
    if (opts.body) headers['Content-Type'] = 'application/json';
    const res = await fetch('https://api.github.com' + path, { cache: 'no-store', ...opts, headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    if (!res.ok) {
      const t = await res.text();
      throw new Error(res.status === 401 ? '열쇠(토큰)가 맞지 않아요. 설정 탭에서 다시 넣어 주세요.'
        : res.status === 403 || res.status === 404 ? '권한이 없어요. 토큰 권한(Issues, Actions 쓰기)과 저장소 이름을 확인해 주세요.'
        : `GitHub 오류 ${res.status}: ${t.slice(0, 120)}`);
    }
    return res.status === 204 ? null : res.json();
  }
  const repo = () => (DEMO ? 'demo/game-studio' : store.repo || registry.repo);

  function toCard(it) {
    const names = it.labels.map((l) => (typeof l === 'string' ? l : l.name));
    const st = names.find((n) => n.startsWith('단계:'));
    const meta = registry.games.find((g) => String(g.issue) === String(it.number));
    return {
      number: it.number, raw: it.title, title: it.title.replace(/^\[(아이디어|정비)\]\s*/, ''), body: it.body || '', state: it.state,
      stage: st ? st.slice(3) : '아이디어', working: names.includes('작업중') || names.includes('자동개발'), auto: names.includes('자동개발'), meta,
      updated: it.updated_at,
    };
  }

  // 자동 새로고침: AI가 일하는 중엔 10초, 평소엔 30초마다. 앱으로 돌아올 때도 바로.
  let loadTimer = null, firstLoad = true, live = false;
  const fresh = new Set();
  const pending = new Map(); // 버튼 누른 카드: 서버에 '작업중'이 붙기 전까지도 작업 중으로 보여 줌
  const rejected = new Map(); // 방금 기각한 카드 번호 → 시각
  function scheduleLoad() { clearTimeout(loadTimer); loadTimer = setTimeout(load, live ? 10000 : 30000); }
  async function load() {
    clearTimeout(loadTimer);
    try {
      // 피드백을 쓰는 중이면 화면을 바꾸지 않고 조금 뒤에 다시
      const a = document.activeElement;
      if (!firstLoad && a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT')) { scheduleLoad(); return; }
      registry = DEMO ? demoRegistry() : await fetch('../registry.json', { cache: 'no-store' }).then((r) => r.json()).catch(() => registry);
      const rk = DEMO ? { ranks: [{ issue: 4, rank: 1, score: 82, reason: '한 손·짧은 판 취향에 맞고 우선순위 판단이 핵심이라 신선함', parts: { 취향: 26, 재미: 21, 시장성: 17, 독창성: 11, 간단함: 7 } }] }
        : await repoFile('web/ideas/rank.json', { ranks: [] });
      auto = DEMO ? demoAuto() : await repoFile('web/ideas/autopilot.json', { log: [] });
      ranks = Object.fromEntries((rk.ranks || []).map((r) => [String(r.issue), r]));
      if (!repo()) { $('conn').textContent = '설정 탭에서 저장소를 연결해 주세요.'; show('settings'); return; }
      const list = await gh(`/repos/${repo()}/issues?state=all&per_page=100&sort=updated`);
      const before = new Set(issues.filter((c) => c.state === 'open' && !c.working).map((c) => c.number));
      // 단계 라벨이 빠진 아이디어도 놓치지 않게 (제목이 [아이디어] 로 시작하면 아이디어로 봄)
      issues = list.filter((i) => !i.pull_request && (i.labels.some((l) => (l.name || l).startsWith('단계:')) || /^\[아이디어\]/.test(i.title))).map(toCard);
      // 방금 기각한 카드는 GitHub 목록이 늦게 바뀌어도 다시 안 보이게 (3분)
      for (const c of issues) {
        const g = rejected.get(c.number);
        if (!g) continue;
        if (c.state === 'closed' || Date.now() - g > 180000) rejected.delete(c.number);
        else { c.state = 'closed'; c.stage = '보관'; }
      }
      for (const c of issues) {
        const p = pending.get(c.number);
        if (!p) continue;
        if (c.working || c.stage !== p.stage || Date.now() - p.at > 180000) pending.delete(c.number);
        else c.working = true;
      }
      const arrived = issues.filter((c) => c.state === 'open' && !c.working && !before.has(c.number));
      if (!firstLoad && arrived.length) {
        arrived.forEach((c) => fresh.add(c.number));
        toast(`🔔 판단할 카드 ${arrived.length}개가 새로 왔어요`);
        if (navigator.vibrate) navigator.vibrate(80);
      }
      $('conn').innerHTML = (DEMO ? '<span class="demo">체험용 데모 화면이에요. 버튼을 눌러도 실제로는 아무것도 안 바뀌어요.</span>' : '')
        + `${esc(repo())} · ${store.token || DEMO ? '자동 새로고침 중' : '읽기 전용 (설정에서 토큰을 넣으면 버튼 사용 가능)'}`;
      for (const k in commentsCache) delete commentsCache[k];
      render();
      await loadRuns();
      autoIdeas();
      firstLoad = false;
    } catch (e) { $('conn').textContent = '⚠️ ' + e.message; }
    scheduleLoad();
  }
  // GitHub 예약 실행(4시간마다)이 가끔 아예 안 돌아서, 앱을 열었을 때 대신 채워 줌.
  // 마지막 아이디어 작업이 4시간 넘게 전이고 판단 대기가 10개 미만이면 모자란 만큼(최대 5개) 요청.
  let autoChecked = 0;
  async function autoIdeas() {
    if (AUTO_IDEAS_PAUSED) return; // ⏸ 대표 요청으로 멈춤 — 다시 켜려면 false 로
    if (DEMO || !store.token || Date.now() - autoChecked < 10 * 60000) return;
    autoChecked = Date.now();
    try {
      const waiting = issues.filter((c) => c.state === 'open' && c.stage === '아이디어').length;
      const want = Math.min(5, 10 - waiting);
      if (want <= 0) return;
      const last = Number(localStorage.getItem('studio.autoIdeas') || 0);
      if (Date.now() - last < 4 * 3600000) return;
      const { workflow_runs: runs } = await gh(`/repos/${repo()}/actions/workflows/ideas.yml/runs?per_page=1`);
      const r = runs && runs[0];
      if (r && (r.status !== 'completed' || Date.now() - new Date(r.created_at) < 4 * 3600000)) return;
      localStorage.setItem('studio.autoIdeas', String(Date.now()));
      await gh(`/repos/${repo()}/actions/workflows/ideas.yml/dispatches`, { method: 'POST', body: { ref: 'main', inputs: { count: String(want), keywords: '', exclude: '' } } });
      toast(`💡 아이디어가 4시간 넘게 안 와서 ${want}개 요청했어요 · 2~3분 걸려요`);
      live = true; setTimeout(load, 5000);
    } catch (e) { /* 다음에 다시 */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

  // 지금 돌고 있는 AI 작업 / 최근 실패를 맨 위에 표시
  const RUN_NAME = { 아이디어: '💡 아이디어 만드는 중', 스튜디오: '🛠 게임 작업 중', 배포: '🚀 사이트에 반영 중' };
  async function loadRuns() {
    let html = '';
    live = false;
    try {
      const { workflow_runs: runs } = await gh(`/repos/${repo()}/actions/runs?per_page=20`);
      const lastOf = {};
      for (const r of runs) {
        if (r.status !== 'completed') {
          live = true;
          const min = Math.max(0, Math.round((Date.now() - new Date(r.created_at)) / 60000));
          html += `<div class="run live"><span><span class="spin"></span> ${esc(RUN_NAME[r.name] || r.name)} · ${min}분째</span><a href="${esc(r.html_url)}" target="_blank" rel="noopener">자세히</a></div>`;
        } else if (!lastOf[r.name]) {
          lastOf[r.name] = r;
          const recent = Date.now() - new Date(r.updated_at) < 24 * 3600 * 1000;
          if (r.conclusion === 'failure' && recent)
            html += `<div class="run bad"><span>⚠️ ${esc(r.name)} 작업이 실패했어요 (${new Date(r.updated_at).toLocaleString('ko-KR')})</span><a href="${esc(r.html_url)}" target="_blank" rel="noopener">로그</a></div>`;
        }
      }
    } catch (e) { /* 토큰이 없으면 표시만 생략 */ }
    $('runs').innerHTML = html;
  }

  // ---------- 화면 ----------
  function show(t) {
    tab = t;
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    ['todo', 'working', 'request', 'all', 'settings'].forEach((k) => { $('tab-' + k).hidden = k !== t; });
  }

  function md(text) {
    const lines = esc(text).replace(/&lt;!--[\s\S]*?--&gt;/g, '').split('\n');
    let out = '', table = [];
    const flush = () => {
      if (!table.length) return;
      const rows = table.filter((r) => !/^\|[\s\-:|]+\|$/.test(r));
      out += '<table>' + rows.map((r) => '<tr>' + r.replace(/^\||\|$/g, '').split('|').map((c) => `<td>${c.trim()}</td>`).join('') + '</tr>').join('') + '</table>';
      table = [];
    };
    for (const l of lines) {
      if (/^\s*\|.*\|\s*$/.test(l)) { table.push(l.trim()); continue; }
      flush();
      if (/^#{1,6}\s/.test(l)) out += `<h4>${l.replace(/^#+\s/, '')}</h4>`;
      else if (l.trim()) out += l + '<br>';
    }
    flush();
    return out
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  }

  function oneLine(c) {
    if (c.meta && c.meta.oneLine) return c.meta.oneLine;
    const m = c.body.match(/##\s*한 줄\s*\n+([^\n]+)/);
    return m ? m[1] : '';
  }

  function balanceTable(meta) {
    if (!meta || !meta.balance || !meta.balance.lastRun) return '';
    const { targets, lastRun } = meta.balance;
    const rows = Object.entries(targets).map(([k, t]) => {
      const v = lastRun.metrics[k]; const ok = v >= t.min && v <= t.max;
      return `<tr><td>${esc(t.why || k)}</td><td>${t.min} ~ ${t.max}</td><td>${(+v).toFixed(2)} ${ok ? '✅' : '❌'}</td></tr>`;
    }).join('');
    return `<details><summary>⚖️ 봇 밸런스 결과 (${esc(lastRun.date)})</summary><div class="md"><table><tr><td>목표</td><td>범위</td><td>봇 결과</td></tr>${rows}</table></div></details>`;
  }

  // 💬 피드백부: 가상 플레이어 한마디 + 고를 수 있는 개선안 (체크하면 승인·보류 때 같이 보내짐)
  function feedbackBox(c, withButtons) {
    const f = c.meta && c.meta.feedback;
    if (!f || !Array.isArray(f.options) || !f.options.length) return '';
    const who = (f.personas || []).map((p) => `<div class="persona"><b>${esc(p.who)}</b> <span class="dim small">${esc(p.verdict || '')}</span><br>“${esc(p.quote)}”</div>`).join('');
    const SIZE = { 작음: '🟢 작음', 중간: '🟡 중간', 큼: '🔴 큼' };
    const pick = withButtons && c.stage === '체험';
    const opts = f.options.map((o) => `<label class="opt"><input type="checkbox" data-opt="${esc(o.title)}"${pick ? '' : ' disabled'}>
      <span><b>${esc(o.title)}</b> <span class="dim small">${esc(SIZE[o.size] || o.size || '')}</span><br><span class="small">${esc(o.why || '')}${o.effect ? ' → ' + esc(o.effect) : ''}</span></span></label>`).join('');
    return `<details class="fb" open><summary>💬 피드백부 의견 · 개선안 ${f.options.length}개</summary>${who}
      <p class="hint">${pick ? '하고 싶은 개선안을 체크하고 ⏸ 보류를 누르면 AI가 그대로 만들어 넣어요. (승인은 개선 없이 다음 단계로)' : '체험 단계에서 골랐던 개선안 후보예요.'}</p>${opts}</details>`;
  }

  // ✨ 품질 점검표 (무료 자동 검사 결과)
  function qualityBox(meta) {
    const q = meta && meta.quality;
    if (!q || !Array.isArray(q.items)) return '';
    const rows = q.items.map((i) => `<div class="qi ${i.ok ? 'ok' : 'no'}">${i.ok ? '✅' : '❌'} ${esc(i.label)}${i.note ? ` <span class="dim small">${esc(i.note)}</span>` : ''}</div>`).join('');
    return `<details class="fb"${q.score < 100 ? ' open' : ''}><summary>✨ 품질 점검표 ${q.pass}/${q.total} (${q.score}점 · ${esc(q.date)})</summary>${rows}</details>`;
  }

  const PARTS_MAX = { 취향: 30, 재미: 25, 시장성: 20, 독창성: 15, 간단함: 10 };
  const scoreTag = (n) => (n >= 75 ? '· 🤖 자동 개발 후보' : n >= 60 ? '· 대표 판단' : '· 정리 대상');

  // 🤖 자동 개발 소식: 맨 위 한 줄 + 누르면 최근 기록
  const AUTO_ICON = { 시작: '🚀', 진행: '🔁', 쉼: '😴', 멈춤: '✋', 끝: '🎁', 실패: '⚠️', 정리: '🧹' };
  function autoBox(full) {
    const log = (auto && auto.log) || [];
    if (!log.length) return full ? '<p class="dim small">아직 자동 개발 소식이 없어요.</p>' : '';
    const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    const line = (e) => `<div class="al"><span>${AUTO_ICON[e.state] || '🤖'}</span><span><b>${esc(e.state)}</b> <span class="dim small">${when(e.at)}</span><br>${esc(e.msg)}</span></div>`;
    if (full) return log.slice(0, 10).map(line).join('');
    const last = log[0];
    if (Date.now() - new Date(last.at) > 48 * 3600e3) return '';
    return `<details class="autonews ${esc(last.state)}"><summary>${AUTO_ICON[last.state] || '🤖'} <b>자동 개발</b> · ${esc(last.msg)}</summary>${log.slice(1, 6).map(line).join('')}</details>`;
  }

  function card(c, withButtons) {
    const play = c.meta
      ? `<button class="play wideplay" data-play="${esc(c.meta.slug)}">▶ 해 보기${c.stage === '아이디어' ? ' (맛보기)' : ''}</button>`
        + (c.meta.hasBot ? `<button class="play wideplay botplay" data-play="${esc(c.meta.slug)}" data-bot="1">🤖 봇이 하는 거 보기</button>` : '')
      : (c.stage === '아이디어' && withButtons ? '<p class="hint">💡 아직 맛보기 화면이 없어요. 보류를 누르면 AI가 바로 해 볼 수 있는 맛보기를 만들어요.</p>' : '');
    const similar = c.meta && c.meta.similarTo ? `<p class="hint">닮은 게임: ${esc(c.meta.similarTo)}<br>다른 점: ${esc(c.meta.difference)}</p>` : '';
    const buttons = withButtons ? `
      <div class="chips">${(QUICK[c.stage] || []).map((q) => `<button class="chip" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <textarea placeholder="피드백 (선택) — 승인·보류할 때 같이 보내져요"></textarea>
      <div class="row">
        ${c.stage !== '보관' && c.stage !== '완성' ? '<button class="btn ok" data-d="승인">✅ 승인</button>' : ''}
        <button class="btn hold" data-d="보류">⏸ 보류</button>
        ${c.stage !== '보관' ? '<button class="btn no" data-d="기각">🗑 기각</button>' : ''}
      </div>
      <p class="hint">${esc(BUTTON_HELP[c.stage])}</p><p class="msg"></p>` : '';
    const rk = c.state === 'open' && ranks[c.number];
    const medal = rk ? (['🥇', '🥈', '🥉'][rk.rank - 1] || '🏅') : '';
    const badge = c.auto ? '<span class="spin"></span> 🤖 자동 개발 중' : c.working ? '<span class="spin"></span> AI 작업 중' : '';
    // 접힌 상태: 아이콘 + 제목 한 줄 (+ 추천 순위·작업 표시). 누르면 아래 내용이 펼쳐짐
    return `<details class="card game" data-n="${c.number}">
      <summary class="sum"><span class="ico s-${esc(c.stage)}">${STAGE_ICON[c.stage] || '•'}</span>
        <span class="mid"><span class="t">${esc(c.meta ? c.meta.title : c.title)}</span>
          <span class="sub2">${esc(c.stage)}${rk ? ` · ${medal} ${rk.rank}위 ${rk.score}점` : ''}${c.meta && c.meta.version ? ' · v' + esc(c.meta.version) : ''}${badge ? ' · ' + badge : ''}</span></span>
        <span class="chev">›</span></summary>
      <div class="body">
      ${rk ? `<div class="rank">${medal} 추천 ${rk.rank}위 · <b>${rk.score}점</b> ${scoreTag(rk.score)}<br><span class="small">${esc(rk.reason)}</span>${rk.parts ? `<br><span class="small parts">${Object.entries(rk.parts).map(([k, v]) => `${esc(k)} ${v}/${PARTS_MAX[k] || '?'}`).join(' · ')}</span>` : ''}</div>` : ''}
      <p class="one">${esc(oneLine(c))}</p>
      ${withButtons && (c.stage === '아이디어' || (c.stage === '보관' && /^\[아이디어\]/.test(c.raw))) ? `<img class="mock" loading="lazy" alt="예상 화면" src="${DEMO ? 'demo-mock.svg' : '../ideas/' + c.number + '.svg'}" onerror="this.remove()">` : ''}
      ${c.meta && c.meta.hasShot ? `<img class="shot" loading="lazy" alt="게임 화면" src="${DEMO ? '../games/dice-tower/shot.png' : '../games/' + esc(c.meta.slug) + '/shot.png?v=' + esc(c.meta.version || '')}" onerror="this.remove()">` : ''}
      ${play}${similar}${feedbackBox(c, withButtons)}${qualityBox(c.meta)}${balanceTable(c.meta)}
      <details data-body${c.stage === '정비' ? ' open' : ''}><summary>${c.stage === '정비' || c.stage === '해결' ? '수정 계획 보기' : '기획 내용 보기'}</summary><div class="md">${md(c.body)}</div></details>
      <details data-comments><summary>AI 진행 기록 보기</summary><div class="md">불러오는 중…</div></details>
      ${buttons}
      ${c.auto && c.state === 'open' ? `<button class="btn ghost wide" data-stopauto="${c.number}">✋ 자동 개발 멈추고 지금 판단하기</button>` : ''}
      <p class="dim small">#${c.number}</p>
      </div>
    </details>`;
  }

  function render() {
    const keep = {};
    document.querySelectorAll('.game').forEach((g) => {
      const ta = g.querySelector('textarea');
      keep[g.closest('section').id + g.dataset.n] = { text: ta ? ta.value : '', card: g.open, open: [...g.querySelectorAll('details')].map((d) => d.open),
        opts: [...g.querySelectorAll('[data-opt]')].map((x) => x.checked) };
    });
    renderInner();
    document.querySelectorAll('.game').forEach((g) => {
      const k = keep[g.closest('section').id + g.dataset.n]; if (fresh.has(Number(g.dataset.n))) g.classList.add('fresh');
      if (openCards.has(g.closest('section').id + g.dataset.n)) g.open = true; // 펼쳐 둔 카드는 새로고침해도 펼친 채로
      if (!k) return;
      if (k.card) g.open = true;
      const ta = g.querySelector('textarea'); if (ta && k.text) ta.value = k.text;
      g.querySelectorAll('details').forEach((d, i) => { if (k.open[i] && !d.open) { d.open = true; } });
      g.querySelectorAll('[data-opt]').forEach((x, i) => { x.checked = !!(k.opts && k.opts[i]); });
    });
  }
  function renderInner() {
    const open = issues.filter((c) => c.state === 'open');
    const rankOf = (c) => (c.stage === '정비' ? -1 : ranks[c.number] ? ranks[c.number].rank : 999);
    const todo = open.filter((c) => !c.working).sort((a, b) => rankOf(a) - rankOf(b));
    const working = open.filter((c) => c.working);
    $('nTodo').textContent = todo.length || '';
    $('nWorking').textContent = working.length || '';
    // 할 일: 단계별로 나눠 보기 (위 칸으로 하나만 골라 볼 수도 있음)
    const ORDER = ['정비', '퀄리티', '밸런스', '체험', '아이디어', '완성', '보관'];
    const has = ORDER.filter((s) => todo.some((c) => c.stage === s));
    if (todoFilter !== '전체' && !has.includes(todoFilter)) todoFilter = '전체';
    const chips = `<div class="chips filt"><button class="chip ${todoFilter === '전체' ? 'on' : ''}" data-filter="전체">전체 ${todo.length}</button>`
      + has.map((s) => `<button class="chip ${todoFilter === s ? 'on' : ''}" data-filter="${s}">${STAGE_ICON[s]} ${s} ${todo.filter((c) => c.stage === s).length}</button>`).join('') + '</div>';
    const shown = has.filter((s) => todoFilter === '전체' || todoFilter === s);
    const news = autoBox(false);
    if ($('autoLog')) $('autoLog').innerHTML = autoBox(true);
    $('tab-todo').innerHTML = news + (todo.length
      ? chips + shown.map((s) => `<h2 class="sec">${STAGE_ICON[s]} ${s} <span class="dim">${todo.filter((c) => c.stage === s).length}</span></h2>`
          + todo.filter((c) => c.stage === s).map((c) => card(c, true)).join('')).join('')
        + '<p class="hint center">제목을 누르면 해 보기·판단 버튼이 펼쳐져요.</p>'
      : '<p class="empty">판단할 게 없어요.<br>“아이디어 요청” 탭에서 새 아이디어를 받아 보세요.</p>');
    $('tab-working').innerHTML = working.length
      ? '<p class="sub">AI가 지금 만들고 있어요. 진행 기록이 자동으로 새로고침돼요.</p>' + working.map((c) => card(c, false)).join('')
      : '<p class="empty">지금 작업 중인 게임이 없어요.</p>';
    $('tab-all').innerHTML = STAGES.map((s) => {
      const g = issues.filter((c) => c.stage === s);
      const cards = g.map((c) => card(c, s === '보관' || s === '완성' || s === '해결')).join('') || '<p class="dim small">없음</p>';
      if (s === '보관' || s === '해결') return `<details class="group"><summary><h2 style="display:inline">${STAGE_ICON[s]} ${s} (${g.length})</h2></summary>
        <p class="hint">${s === '해결' ? '고쳐서 닫은 정비 기록이에요.' : '기각한 것들이에요.'} 글 몇 줄짜리라 용량은 거의 없고, AI가 같은 아이디어를 다시 내지 않게 기록으로만 남겨요. 마음이 바뀌면 보류로 다시 꺼낼 수 있어요.</p>${cards}</details>`;
      return `<div class="group"><h2 class="sec">${STAGE_ICON[s]} ${s} <span class="dim">${g.length}</span></h2>${cards}</div>`;
    }).join('');
    document.querySelectorAll('#tab-working details.game[open] details[data-comments]').forEach((d) => { d.open = true; loadComments(d); });
  }

  async function loadComments(det) {
    const n = det.closest('.game').dataset.n;
    const box = det.querySelector('.md');
    try {
      const list = commentsCache[n] || (commentsCache[n] = await gh(`/repos/${repo()}/issues/${n}/comments?per_page=100`));
      const p = pending.get(Number(n));
      const starting = p ? `<div class="cmt"><div class="who">🤖 AI · 방금</div><span class="spin"></span> ${p.d} 받았어요. 작업 준비 중이에요 (보통 10~30초)</div>` : '';
      box.innerHTML = starting + list.slice(-8).map((c) => `<div class="cmt"><div class="who">${c.body.startsWith('/') ? '🙋 나' : '🤖 AI'} · ${new Date(c.created_at).toLocaleString('ko-KR')}</div>${md(c.body)}</div>`).join('') || (starting ? '' : '아직 기록이 없어요.');
    } catch (e) { box.textContent = e.message; }
  }

  // 게임을 앱 안에서 바로 해 보고, 그 화면에서 바로 판단
  let playing = null;
  function openPlayer(box, slug, bot) {
    playing = box.dataset.n;
    const c = issues.find((x) => String(x.number) === playing) || {};
    $('pTitle').textContent = (c.meta && c.meta.title) || c.title || slug;
    $('pFrame').src = `../games/${slug}/?${bot ? 'bot&' : ''}t=${Date.now()}`;
    $('pFb').value = box.querySelector('textarea') ? box.querySelector('textarea').value : '';
    const canDecide = !!box.querySelector('button[data-d]');
    $('pBar').hidden = !canDecide;
    ['승인', '보류', '기각'].forEach((d) => { const b = document.querySelector(`[data-pd="${d}"]`); b.hidden = !box.querySelector(`button[data-d="${d}"]`); });
    $('player').hidden = false; document.body.style.overflow = 'hidden';
  }
  function closePlayer() { $('player').hidden = true; $('pFrame').src = 'about:blank'; document.body.style.overflow = ''; playing = null; }

  let toastTimer;
  function toast(text, onTap) {
    let el = document.getElementById('toast');
    if (!el) { el = document.createElement('div'); el.id = 'toast'; el.className = 'toast'; document.body.appendChild(el); }
    el.textContent = text; el.classList.add('show');
    el.onclick = () => { el.classList.remove('show'); if (onTap) onTap(); };
    el.style.cursor = onTap ? 'pointer' : '';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
  }

  // ---------- 동작 ----------
  document.addEventListener('click', async (ev) => {
    const stop = ev.target.closest && ev.target.closest('[data-stopauto]');
    if (stop) {
      stop.disabled = true;
      try {
        if (!DEMO) await gh(`/repos/${repo()}/issues/${stop.dataset.stopauto}/labels/${encodeURIComponent('자동개발')}`, { method: 'DELETE' });
        toast('✋ 자동 개발을 멈췄어요. 지금 만들고 있는 버전이 끝나면 할 일에 올라와요.');
        setTimeout(load, 1500);
      } catch (e) { stop.disabled = false; toast('⚠️ ' + e.message); }
      return;
    }
    const t = ev.target;
    if (t.matches('#tabs button')) return show(t.dataset.tab);
    if (t.matches('[data-filter]')) { todoFilter = t.dataset.filter; return render(); }
    if (t.closest('[data-play]')) { const b = t.closest('[data-play]'); return openPlayer(t.closest('.game'), b.dataset.play, !!b.dataset.bot); }
    if (t.matches('#pClose')) return closePlayer();
    if (t.matches('[data-pd]')) {
      const box = document.querySelector(`.game[data-n="${playing}"]`);
      const btn = box && box.querySelector(`button[data-d="${t.dataset.pd}"]`);
      if (btn) { box.querySelector('textarea').value = $('pFb').value; closePlayer(); btn.click(); }
      return;
    }
    if (t.matches('[data-quick]')) {
      const ta = t.closest('.game').querySelector('textarea');
      ta.value = (ta.value ? ta.value.trim() + '\n' : '') + t.dataset.quick;
      return;
    }
    if (t.matches('button[data-d]')) {
      const box = t.closest('.game'), n = box.dataset.n, d = t.dataset.d, msg = box.querySelector('.msg');
      if (!store.token && !DEMO) { msg.textContent = '버튼을 쓰려면 설정 탭에서 토큰을 넣어 주세요.'; return; }
      const chosen = d !== '보류' ? [] : [...box.querySelectorAll('[data-opt]:checked')].map((x) => '- ' + x.dataset.opt);
      const fb = [chosen.length ? '선택한 개선:\n' + chosen.join('\n') : '', box.querySelector('textarea').value.trim()].filter(Boolean).join('\n\n');
      const card = issues.find((c) => String(c.number) === n);
      fresh.delete(Number(n));
      box.querySelectorAll('button[data-d]').forEach((b) => { b.disabled = true; });
      t.innerHTML = '<span class="spin"></span>보내는 중';
      try {
        await gh(`/repos/${repo()}/issues/${n}/comments`, { method: 'POST', body: { body: `/${d}${fb ? '\n' + fb : ''}` } });
        delete commentsCache[n];
        if (d === '기각') {
          // 기각은 기다리지 않고 바로 치움 (취향 메모·새 아이디어는 뒤에서 자동)
          if (!DEMO) gh(`/repos/${repo()}/issues/${n}`, { method: 'PATCH', body: { state: 'closed', labels: ['단계:보관'] } }).catch(() => {});
          const wasIdea = card && card.stage === '아이디어';
          if (card) { card.state = 'closed'; card.stage = '보관'; rejected.set(card.number, Date.now()); }
          box.classList.add('gone');
          setTimeout(render, 350);
          toast(wasIdea ? '🗑 기각했어요 · 대신할 새 아이디어를 뒤에서 만들고 있어요' : '🗑 기각했어요 · 보관함으로 옮겼어요');
        } else {
          // 바로 '작업 중'으로 옮김
          if (card) { card.working = true; pending.set(card.number, { stage: card.stage, at: Date.now(), d }); }
          box.classList.add('gone');
          setTimeout(render, 350);
          toast(d === '승인' ? '✅ 승인 · AI가 작업을 시작해요 (눌러서 보기)' : '⏸ 보류 · 피드백대로 고치기 시작해요 (눌러서 보기)', () => show('working'));
        }
        live = true; setTimeout(load, 5000);
      } catch (e) {
        msg.textContent = '⚠️ ' + e.message;
        t.textContent = { 승인: '✅ 승인', 보류: '⏸ 보류', 기각: '🗑 기각' }[d];
        box.querySelectorAll('button[data-d]').forEach((b) => { b.disabled = false; });
      }
    }
  });
  // 펼친 카드 기억 (자동 새로고침·앱 다시 열기 후에도 유지)
  document.addEventListener('toggle', (ev) => {
    const g = ev.target;
    if (g.matches && g.matches('details.game') && g.closest('section')) {
      const key = g.closest('section').id + g.dataset.n;
      if (g.open) openCards.add(key); else openCards.delete(key);
      sessionStorage.setItem('studio.open', JSON.stringify([...openCards]));
    }
  }, true);
  document.addEventListener('toggle', (ev) => {
    if (ev.target.matches && ev.target.matches('details[data-comments]') && ev.target.open) loadComments(ev.target);
    // 작업 중 카드를 펼치면 진행 기록도 바로 펼침
    if (ev.target.matches && ev.target.matches('#tab-working details.game') && ev.target.open) {
      const d = ev.target.querySelector('details[data-comments]'); if (d && !d.open) d.open = true;
    }
  }, true);

  // 아이디어 요청
  function renderChips() {
    const all = [...new Set([...KEYWORDS, ...picked])];
    $('kwChips').innerHTML = all.map((k) => `<button class="chip ${picked.has(k) ? 'on' : ''}" data-kw="${esc(k)}">${esc(k)}</button>`).join('');
    $('mixNote').textContent = picked.size === 0 ? '키워드를 안 고르면 AI가 자유롭게 내요.'
      : picked.size === 1 ? `모든 아이디어에 “${[...picked][0]}”을(를) 넣어요.`
      : `고른 키워드 ${picked.size}개를 아이디어마다 다르게 섞어요. (각 키워드는 최소 한 번씩)`;
    $('count').textContent = count;
  }
  $('kwChips').addEventListener('click', (e) => {
    const k = e.target.dataset.kw; if (!k) return;
    picked.has(k) ? picked.delete(k) : picked.add(k); renderChips();
  });
  $('kwAdd').onclick = () => { const v = $('kwCustom').value.trim().replace(/,/g, ' '); if (v) { picked.add(v); $('kwCustom').value = ''; renderChips(); } };
  $('minus').onclick = () => { count = Math.max(1, count - 1); renderChips(); };
  $('plus').onclick = () => { count = Math.min(10, count + 1); renderChips(); };
  $('sendReq').onclick = async () => {
    if (!store.token && !DEMO) { $('reqMsg').textContent = '설정 탭에서 토큰을 먼저 넣어 주세요.'; return; }
    $('sendReq').disabled = true;
    $('sendReq').innerHTML = '<span class="spin"></span> 보내는 중';
    try {
      await gh(`/repos/${repo()}/actions/workflows/ideas.yml/dispatches`, {
        method: 'POST',
        body: { ref: 'main', inputs: { count: String(count), keywords: [...picked].join(','), exclude: $('exclude').value.trim() } },
      });
      $('reqMsg').textContent = `아이디어 ${count}개를 요청했어요. 맨 위에 “아이디어 만드는 중” 표시가 뜨고, 끝나면 “할 일” 탭에 올라와요.`;
      toast(`💡 아이디어 ${count}개 요청 · 보통 2~3분 걸려요`);
      live = true; setTimeout(load, 5000);
    } catch (e) { $('reqMsg').textContent = '⚠️ ' + e.message; }
    $('sendReq').disabled = false;
    $('sendReq').textContent = '아이디어 요청 보내기';
  };

  // 🤖 자동 개발: 추천 1위 아이디어로 체험판 → 8번 다듬기 (매일 새벽 3시에도 자동)
  $('autoGo').onclick = async () => {
    if (!store.token && !DEMO) { $('autoMsg').textContent = '설정 탭에서 토큰을 먼저 넣어 주세요.'; return; }
    $('autoGo').disabled = true;
    try {
      if (!DEMO) await gh(`/repos/${repo()}/actions/workflows/autopilot.yml/dispatches`, { method: 'POST', body: { ref: 'main', inputs: { issue: '', round: '0', wait: '60' } } });
      $('autoMsg').textContent = '시작했어요. 1~2분 뒤 추천 1위 아이디어가 “AI 작업 중” 탭에 “🤖 자동 개발 중”으로 보여요. 체험판이 나오고 약 1시간마다 한 번씩, 8번 다듬은 뒤 할 일에 올라와요.';
      toast('🤖 자동 개발 시작'); live = true; setTimeout(load, 8000);
    } catch (e) { $('autoMsg').textContent = '⚠️ ' + e.message; }
    $('autoGo').disabled = false;
  };

  // 설정
  $('repo').value = store.repo; $('token').value = store.token;
  $('save').onclick = () => {
    const r = $('repo').value.trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, '');
    localStorage.setItem('studio.repo', r); localStorage.setItem('studio.token', $('token').value.trim());
    $('setMsg').textContent = '저장했어요.'; load();
  };
  $('forget').onclick = () => { localStorage.removeItem('studio.token'); $('token').value = ''; $('setMsg').textContent = '토큰을 지웠어요.'; };
  $('refresh').onclick = () => load();


  // ---------- 데모 (?demo) : 설정 전에 화면을 미리 보는 용도 ----------
  function demoAuto() {
    const t = (m) => new Date(Date.now() - m * 60000).toISOString();
    return { log: [
      { at: t(3), state: '쉼', msg: '75점 넘는 아이디어가 없어서 쉬었어요 (가장 높은 것: #9 68점). 새 아이디어가 쌓이면 내일 새벽 3시에 다시 골라요.' },
      { at: t(4), state: '정리', msg: '60점 미만 아이디어 2개를 보관함으로 정리했어요 (#6 48점, #7 55점)' },
    ] };
  }
  function demoRegistry() {
    return { repo: 'demo/game-studio', games: [{ slug: 'dice-tower', title: '주사위 탑', issue: 1, stage: '밸런스',
      oneLine: '주사위 3개를 공격과 방어에 나눠 10층 탑을 오르는 5분짜리 턴제 게임', genre: '턴제',
      similarTo: '주사위로 행동을 정하는 로그라이트류 (장르 차용)', difference: '카드·덱 없이 공격/방어 나누기 한 가지 결정만 반복',
      hasShot: true, hasBot: true,
      quality: { date: '2026-12-08', score: 82, pass: 9, total: 11, items: [
        { id: 'title', label: '첫 화면에 게임 제목이 보임', ok: true }, { id: 'howto', label: '규칙·하는 법 설명이 있음', ok: true },
        { id: 'mute', label: '소리 끄기 버튼', ok: false }, { id: 'save', label: '최고 기록·진행이 저장됨', ok: false, note: '30번 눌러 봤을 땐 저장 안 됨' },
        { id: 'desktop', label: '컴퓨터 화면에서도 가운데에 반듯하게', ok: true }, { id: 'botLong', label: '봇이 20초 동안 쉬지 않고 플레이', ok: true, note: '46번 누름' }] },
      feedback: { date: '2026-12-07', version: '0.3', personas: [
        { who: '🙂 가볍게 즐기는 사람', verdict: '한 판 더', quote: '규칙이 바로 이해돼요. 근데 3층쯤부터 매번 똑같이 나눠요.' },
        { who: '🔥 잘하는 사람', verdict: '아쉬움', quote: '방어 몰빵이 거의 정답이라 고민할 게 적어요.' },
        { who: '👀 처음 보는 사람', verdict: '궁금함', quote: '첫 화면에서 뭘 눌러야 할지는 금방 알겠어요.' }],
        options: [
          { id: 'relic', title: '층마다 유물 3개 중 1개 고르기', why: '중반이 단조로움', effect: '판마다 다른 전략', size: '중간' },
          { id: 'enemy-intent', title: '적의 다음 행동 미리 보여주기', why: '방어 몰빵이 정답', effect: '공격·방어 판단이 의미 있어짐', size: '작음' },
          { id: 'daily', title: '오늘의 탑 (매일 같은 주사위)', why: '다시 할 이유가 약함', effect: '매일 들어올 이유', size: '작음' }] },
      balance: { targets: { clearRate: { min: 0.3, max: 0.45, why: '클리어율' }, avgTurnsPerFloor: { min: 2, max: 3.2, why: '층당 턴 수' }, bossDeathRate: { min: 0.15, max: 0.35, why: '보스에서 지는 비율' } },
        lastRun: { date: '2026-12-07', metrics: { clearRate: 0.338, avgTurnsPerFloor: 3.13, bossDeathRate: 0.267 } } } }] };
  }
  function demoApi(path, opts) {
    if (opts.method === 'POST' || opts.method === 'PATCH') return new Promise((r) => setTimeout(() => r(null), 400));
    if (path.includes('/actions/runs')) return Promise.resolve({ workflow_runs: [
      { name: '아이디어', status: 'in_progress', created_at: new Date(Date.now() - 120000).toISOString(), html_url: '#' }] });
    if (path.includes('/comments')) return Promise.resolve([
      { body: '🎬 **승인** 접수 (체험 단계). 봇을 만들어 수천 판 돌리고, 목표에 맞게 수치를 자동으로 조절해요.', created_at: '2026-12-07T06:10:00Z' },
      { body: '⚖️ [1/2] 봇 완성 — 1,500판 0.04초. 첫 결과: 클리어 0%, 9~10층에서 몰살', created_at: '2026-12-07T06:14:00Z' },
      { body: '⚖️ **봇 밸런스를 맞췄어요.** 직접 해 보시고 괜찮으면 승인, 고칠 점은 보류 + 피드백.\n| 목표 | 결과 |\n|---|---|\n| 클리어 30~45% | 33.8% ✅ |', created_at: '2026-12-07T06:16:00Z' }]);
    const L = (n) => [{ name: n }];
    return Promise.resolve([
      { number: 1, title: '주사위 탑', body: '## 한 줄\n주사위 3개를 공격과 방어에 나눠 10층 탑을 오르는 게임', state: 'open', labels: L('단계:밸런스') },
      { number: 4, title: '[아이디어] 접시 돌리기 — 쓰러지기 직전 접시만 골라 돌리는 한 손 방치 게임', state: 'open', labels: L('단계:아이디어'),
        body: '## 한 줄\n쓰러지기 직전 접시만 골라 돌리는 한 손 방치 게임\n## 규칙 3줄\n1. 막대 위 접시가 점점 느려져요\n2. 탭하면 그 접시가 다시 빨라져요\n3. 하나라도 떨어지면 끝, 시간이 갈수록 접시가 늘어요\n## 쓴 키워드\n한 손 조작, 1분 한 판\n## 닮은 기존 게임 / 다른 점\n여러 개를 동시에 관리하는 저글링류. 다른 점: 해금되는 접시마다 속도 곡선이 달라 우선순위 판단이 핵심' },
      { number: 5, title: '[아이디어] 증강 벽돌 — 벽돌을 깰 때마다 증강 3개 중 1개를 고르는 블록 깨기', state: 'open', labels: [{ name: '단계:아이디어' }, { name: '작업중' }],
        body: '## 한 줄\n층마다 증강을 골라 공을 키우는 블록 깨기' },
      { number: 6, title: '[정비] 체험판 테스트 실패', state: 'open', labels: L('단계:정비'),
        body: '## 한 줄\n반딧불 항아리 규칙 코드가 Node에서 안 불러져서 테스트가 실패했어요. 불러오는 부분만 고치면 돼요.\n## 원인 (분류: 게임)\nlogic.js 가 브라우저 전용 window 를 바로 써서 봇 시뮬레이터가 못 읽음\n## 이렇게 고칠게요\n1. logic.js 맨 위를 브라우저·Node 둘 다 되는 형태로 바꿈\n2. 테스트 다시 실행\n## 바꿀 파일\n- web/games/firefly-jar/logic.js — 불러오는 부분 5줄\n## 위험도: 낮음 (게임 폴더 하나만 바뀜)' },
      { number: 2, title: '색 섞기 정원', body: '## 한 줄\n물감을 섞어 꽃 색을 맞추는 퍼즐', state: 'closed', labels: L('단계:보관') },
    ]);
  }

  renderChips();
  show('todo');
  load();
})();
