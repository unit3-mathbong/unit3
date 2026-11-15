const $ = id => document.getElementById(id);
const eventLabels = {
  session_start: '게임 시작', round_select: '라운드 선택', round_done: '라운드 완료', go_home: '메인으로 이동',
  ranking_open: '랭킹 열기', register: '랭킹 등록', problem_shown: '문제 표시', level_shown: '스테이지 표시',
  answer_edit: '답 입력 변경', answer_invalid: '답 형식 오류', answer_submit: '답 제출', answer_result: '답 결과',
  hint_open: '힌트 열기', hint_close: '힌트 닫기', aim_change: '조준 변경', view_change: '시점 변경',
  throw: '던지기', throw_result: '던지기 결과', throw_error: '던지기 오류', param_change: '매개변수 변경',
  shot: '슛 시도', shot_result: '슛 결과', guide_open: '안내 열기', guide_close: '안내 닫기',
  buddy_off: '친구 숨기기', buddy_grab: '친구 잡기', buddy_pet: '친구 쓰다듬기', buddy_toss: '친구 던지기',
  mascot_spin: '마스코트 회전', viewport: '화면 정보', visibility: '화면 표시 상태', error: '요청 오류',
};
const fieldLabels = {
  stage: '단계', question: '문제', value: '입력값', correct: '정답 여부', attempt: '시도 번호', attempts_used: '사용한 시도 수',
  points: '기록된 점수', think_ms: '입력 전 경과값 (ms)', hint_open: '힌트 열림', turn: '차례', rack: '핀 배치',
  aim: '조준값', view: '시점', retry: '재시도', distance: '거리', answer: '정답값', success: '성공 여부',
  hit: '충돌', seed: '시드', launched_ms: '발사 시간값 (ms)', round: '라운드 / 단계', i: '문제 인덱스',
  p: 'p', q: 'q', a: 'a', b: 'b', perfect: '정중앙 여부', bank: '뱅크슛 여부',
  hoop_x: '골대 X', hoop_y: '골대 Y', obstacles: '장애물 수', defenders: '수비수 수',
  place: '안내 위치', pages: '읽은 페이지 수', read_ms: '안내 경과값 (ms)', held_ms: '잡고 있던 시간값 (ms)',
  x: 'X 좌표', y: 'Y 좌표', count: '횟수', hidden: '화면 숨김', completed: '완료 여부', path: '요청 경로', status: '응답 상태',
};
const roundLabels = {0: '0 · 공통 화면', 1: '1 · 볼링', 2: '2 · 야구', 3: '3 · 농구'};
let token = '', generation = 0, controller = null, busy = false, authenticated = false;
let applied = null, cursor = null, rowCount = 0;
const seen = new Set();
let exporting = false;
const downloadURLs = new Map();
function releaseDownload(url) {
  clearTimeout(downloadURLs.get(url));
  downloadURLs.delete(url);
  URL.revokeObjectURL(url);
}
const number = value => Number(value ?? 0).toLocaleString('ko-KR');
const label = (map, key) => Object.hasOwn(map, key) ? map[key] : key;
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = String(text);
  if (className) el.className = className;
  return el;
}
function time(value) {
  if (!value) return '시각 없음';
  const text = String(value);
  // Older API serializers omit the UTC suffix; never interpret these as local time.
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? text : `${text}Z`);
  return Number.isNaN(date.getTime()) ? '시각 형식 확인 필요' : date.toLocaleString('ko-KR', {timeZone: 'Asia/Seoul', hour12: false});
}
function status(message, error = false) {
  $('status').textContent = message;
  $('status').dataset.error = String(error);
}
function setBusy(value) {
  busy = value;
  $('dashboard').setAttribute('aria-busy', String(value));
  $('connect').disabled = value;
  $('key').disabled = value;
  for (const el of $('filters').querySelectorAll('input, select, button')) el.disabled = value;
  for (const el of document.querySelectorAll('.session-button')) el.disabled = value;
  $('more').disabled = value;
  $('export').disabled = value || !authenticated || !applied;
  $('cancel-export').hidden = !exporting;
}
function clearSession(message, error = false) {
  generation++;
  controller?.abort();
  controller = null;
  exporting = false;
  for (const url of downloadURLs.keys()) releaseDownload(url);
  token = '';
  authenticated = false;
  applied = null;
  cursor = null;
  rowCount = 0;
  seen.clear();
  $('key').value = '';
  $('filters').reset();
  for (const id of ['metrics', 'rounds', 'types', 'day-chart', 'events', 'updated', 'applied', 'row-count', 'end']) $(id).replaceChildren();
  $('dashboard').hidden = true;
  $('auth-panel').hidden = false;
  $('more').hidden = true;
  $('empty').hidden = true;
  setBusy(false);
  status(message, error);
}
function readFilters() {
  const params = new URLSearchParams(new FormData($('filters')));
  for (const [key, value] of [...params]) if (!value) params.delete(key);
  // datetime-local has no zone; the page works in KST throughout.
  for (const key of ['start', 'end']) if (params.has(key)) params.set(key, `${params.get(key).slice(0, 16)}:00+09:00`);
  params.set('limit', '50');
  return params;
}
function distribution(id, rows, key, name) {
  const root = $(id);
  root.replaceChildren();
  if (!rows.length) { root.append(node('p', '수집된 기록 없음', 'help')); return; }
  const max = Math.max(1, ...rows.map(row => Number(row.count)));
  for (const row of rows) {
    const wrap = node('div', undefined, 'bar-row');
    const heading = node('div', undefined, 'bar-label');
    heading.append(node('span', name(row[key])), node('b', `${number(row.count)}건`));
    const track = node('div', undefined, 'bar-track');
    track.setAttribute('aria-hidden', 'true');
    const fill = node('div', undefined, 'bar-fill');
    fill.style.width = `${Math.max(0, Math.min(100, Number(row.count) / max * 100))}%`;
    track.append(fill);
    wrap.append(heading, track);
    root.append(wrap);
  }
}
function overview(data, params) {
  const metrics = [
    ['수집 이벤트', data.summary.events, '도착한 이벤트 수'],
    ['세션', data.summary.sessions, '서로 다른 세션 ID 수'],
    ['방문 브라우저 ID', data.summary.visitors, '사람 수가 아닙니다'],
    ['세션 없는 이벤트', data.summary.sessionless, '세션 ID가 없는 기록'],
  ];
  $('metrics').replaceChildren(...metrics.map(([title, value, hint]) => {
    const card = node('article', undefined, 'metric');
    card.append(node('span', title), node('strong', number(value)), node('small', hint));
    return card;
  }));
  distribution('rounds', data.rounds, 'round', value => label(roundLabels, value) ?? '라운드 없음');
  distribution('types', data.types, 'type', value => `${label(eventLabels, value)} (${value})`);
  distribution('day-chart', data.days, 'day', value => value);
  const clock = key => params.get(key).slice(0, 16).replace('T', ' ');
  const period = params.has('start') || params.has('end')
    ? `${params.has('start') ? clock('start') : `종료 전 ${params.get('days')}일`} ~ ${params.has('end') ? clock('end') : '현재'} (KST)`
    : `최근 ${params.get('days')}일`;
  $('applied').textContent = `${period} · ${params.has('round') ? label(roundLabels, params.get('round')) : '전체 라운드'} · ${params.get('type') || '전체 유형'} · ${params.has('session_id') ? `세션 ${params.get('session_id')}` : '전체 세션'}`;
  $('updated').textContent = `집계 조회 시각: ${time(data.updated_at)} (KST)`;
}
function payloadView(payload) {
  const content = node('div', undefined, 'payload');
  if (payload == null || !Object.keys(payload).length) {
    content.append(node('p', payload == null ? '추가 데이터 없음' : '빈 데이터 객체', 'help'));
    return content;
  }
  const list = node('dl');
  for (const [key, value] of Object.entries(payload)) {
    const row = node('div', undefined, 'field');
    const title = node('dt', Object.hasOwn(fieldLabels, key) ? `${fieldLabels[key]} (${key})` : key);
    const cell = node('dd');
    // Keep nested structure intact without ever interpreting telemetry as markup.
    cell.append(node('pre', JSON.stringify(value, null, 2)));
    row.append(title, cell);
    list.append(row);
  }
  content.append(list);
  return content;
}
function eventCard(event) {
  const card = node('article', undefined, 'event-card');
  const head = node('div', undefined, 'event-head');
  const title = node('div');
  title.append(node('h3', label(eventLabels, event.type)), node('small', `${event.type} · ID ${event.id}`));
  head.append(title, node('time', `${time(event.created_at)} KST`));
  const meta = node('dl', undefined, 'event-meta');
  for (const [titleText, value] of [
    ['라운드', label(roundLabels, event.round) ?? '없음'],
    ['client_ms · 소요 시간 아님', event.client_ms ?? '없음'],
    ['세션 ID', event.session_id ?? '없음'], ['방문 브라우저 ID', event.visitor_id ?? '없음'],
  ]) {
    const item = node('div');
    const cell = node('dd', value);
    if (titleText === '세션 ID' && event.session_id) {
      const shortcut = node('button', '이 세션 조건 넣기', 'session-button');
      shortcut.type = 'button';
      shortcut.disabled = busy;
      shortcut.addEventListener('click', () => {
        $('session').value = event.session_id;
        $('session').focus();
        status('세션 조건을 넣었습니다. 다른 조건을 확인하고 적용 버튼을 눌러 주세요.');
      });
      cell.append(shortcut);
    }
    item.append(node('dt', titleText), cell);
    meta.append(item);
  }
  const detail = node('details');
  detail.append(node('summary', '추가 데이터 보기 · payload'));
  detail.addEventListener('toggle', () => {
    if (detail.open && detail.childElementCount === 1) detail.append(payloadView(event.payload));
  });
  card.append(head, meta, detail);
  return card;
}
function appendEvents(data) {
  for (const event of data.events) {
    // IDs and cursors remain strings, including values above Number.MAX_SAFE_INTEGER.
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    $('events').append(eventCard(event));
    rowCount++;
  }
  cursor = data.next_cursor;
  $('row-count').textContent = `${number(rowCount)}개 표시`;
  $('empty').hidden = rowCount !== 0;
  $('more').hidden = !cursor;
  $('end').textContent = cursor ? '버튼을 눌러 이전 기록을 불러옵니다.' : rowCount ? '이 조건의 마지막 기록입니다.' : '';
}
function responseError(code) {
  const messages = {
    401: '관리자 키가 올바르지 않거나 인증이 만료되었습니다. 다시 접속해 주세요.',
    403: '이 기록에 접근할 권한이 없습니다.',
    422: '조회 조건을 확인해 주세요. 일수, 유형, 세션 ID 형식이 올바르지 않거나 시각 범위가 잘못되었습니다(시작이 종료보다 늦음, 미래 시작, 90일 초과).',
    429: '관리자 요청 한도에 도달했습니다. 잠시 기다린 뒤 다시 시도해 주세요.',
    503: '상세 기록 서비스를 현재 사용할 수 없습니다. 서버 설정이나 데이터베이스 상태를 확인해 주세요. 관리자 키 오류와는 다릅니다.',
  };
  return messages[code] || `기록을 불러오지 못했습니다. 서버 응답: ${code}. 잠시 후 다시 시도해 주세요.`;
}
async function load(params, more = false) {
  if (busy || !token) return;
  const requestGeneration = generation;
  const initial = !authenticated;
  controller = new AbortController();
  const requestController = controller;
  const timeout = setTimeout(() => requestController.abort(), 15000);
  setBusy(true);
  status(more ? '이전 기록을 불러오는 중입니다…' : '조회 조건에 맞는 기록을 불러오는 중입니다…');
  try {
    const query = new URLSearchParams(params);
    if (more && cursor) query.set('before_id', cursor);
    const response = await fetch(`/api/admin/detail?${query}`, {
      method: 'GET', headers: {Authorization: `Bearer ${token}`}, cache: 'no-store', signal: requestController.signal,
    });
    if (requestGeneration !== generation) return;
    if (response.status === 401) {
      clearSession(responseError(401), true);
      $('key').focus();
      return;
    }
    if (!response.ok) throw new Error(responseError(response.status));
    const data = await response.json();
    if (requestGeneration !== generation) return;
    if (!data.summary || !Array.isArray(data.events) || !Array.isArray(data.types) || !Array.isArray(data.rounds) || !Array.isArray(data.days) ||
        !(data.next_cursor === null || typeof data.next_cursor === 'string' && /^[1-9]\d*$/.test(data.next_cursor)) ||
        data.events.some(event => typeof event.id !== 'string')) throw new Error('서버 응답 형식을 확인할 수 없습니다. 다시 시도해 주세요.');
    if (!more) {
      overview(data, params);
      applied = new URLSearchParams(params);
      $('events').replaceChildren();
      seen.clear();
      rowCount = 0;
    }
    appendEvents(data);
    authenticated = true;
    $('auth-panel').hidden = true;
    $('dashboard').hidden = false;
    status(more ? '이전 기록을 추가했습니다. 집계는 처음 조회한 시점 기준입니다.' : '조회를 마쳤습니다. 표시된 집계와 목록에 같은 조건이 적용되었습니다.');
    if (initial) $('logout').focus();
  } catch (error) {
    if (requestGeneration !== generation) return;
    const message = error.name === 'AbortError' ? '서버 응답이 지연됩니다. 잠시 후 다시 시도해 주세요.' : error instanceof TypeError ? '서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.' : error.message;
    if (initial) { clearSession(message, true); $('key').focus(); }
    else status(`${message} 기존 조회 결과는 그대로 유지됩니다.`, true);
  } finally {
    clearTimeout(timeout);
    if (requestGeneration === generation) { controller = null; setBusy(false); }
  }
}
async function exportJSON() {
  if (busy || !authenticated || !token || !applied) return;
  const requestGeneration = generation;
  const query = new URLSearchParams(applied);
  query.delete('before_id');
  query.delete('limit');
  const requestController = new AbortController();
  controller = requestController;
  let timedOut = false;
  const timeout = setTimeout(() => { timedOut = true; requestController.abort(); }, 120000);
  exporting = true;
  setBusy(true);
  status('적용된 조건의 전체 기록을 준비하고 있습니다. 기록이 많으면 시간이 걸릴 수 있습니다…');
  try {
    const response = await fetch(`/api/admin/detail/export?${query}`, {
      method: 'GET', headers: {Authorization: `Bearer ${token}`}, cache: 'no-store', signal: requestController.signal,
    });
    if (requestGeneration !== generation) return;
    if (response.status === 401) {
      clearSession(responseError(401), true);
      $('key').focus();
      return;
    }
    if (!response.ok) throw new Error(responseError(response.status));
    // Parsing the complete body rejects truncated JSON before any file is offered.
    const data = await response.json();
    if (requestGeneration !== generation) return;
    if (requestController.signal.aborted) throw new DOMException('Aborted', 'AbortError');
    if (!data || typeof data.exported_at !== 'string' || !data.filters || !Array.isArray(data.events) ||
        data.events.some(event => !event || typeof event.id !== 'string')) {
      throw new Error('내보내기 응답 형식을 확인할 수 없습니다. 파일을 저장하지 않았습니다.');
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    // Give the browser time to begin reading the Blob; logout also revokes it.
    downloadURLs.set(url, setTimeout(() => releaseDownload(url), 60000));
    const link = node('a');
    link.href = url;
    link.download = `sm-events-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    link.hidden = true;
    document.body.append(link);
    try { link.click(); } catch (error) { releaseDownload(url); throw error; } finally { link.remove(); }
    status(`적용된 조건의 전체 기록 ${number(data.events.length)}건을 JSON 다운로드로 전달했습니다. 브라우저의 다운로드 목록을 확인해 주세요.`);
  } catch (error) {
    if (requestGeneration !== generation) return;
    const message = requestController.signal.aborted
      ? timedOut ? '내보내기 대기 시간(2분)을 초과했습니다. 기간을 줄이거나 잠시 후 다시 시도해 주세요.' : '내보내기를 취소했습니다.'
      : error.name === 'SyntaxError' ? '응답이 완전한 JSON이 아니어서 파일을 저장하지 않았습니다.'
      : error instanceof TypeError ? '내보내기에 실패했습니다. 연결 상태를 확인해 주세요.' : error.message;
    status(`${message} 기존 조회 결과는 그대로 유지됩니다.`, true);
  } finally {
    clearTimeout(timeout);
    if (requestGeneration === generation) { controller = null; exporting = false; setBusy(false); }
  }
}
for (const [value, text] of Object.entries(eventLabels)) {
  const option = node('option', text);
  option.value = value;
  $('event-types').append(option);
}
$('login').addEventListener('submit', event => {
  event.preventDefault();
  if (busy) return;
  generation++;
  token = $('key').value;
  $('key').value = '';
  load(readFilters());
});
$('filters').addEventListener('submit', event => { event.preventDefault(); if (!busy) load(readFilters()); });
// The #reset button shadows form.reset, so call the prototype method.
$('reset').addEventListener('click', () => { if (!busy) { HTMLFormElement.prototype.reset.call($('filters')); load(readFilters()); } });
$('more').addEventListener('click', () => { if (applied && cursor) load(applied, true); });
$('export').addEventListener('click', exportJSON);
$('cancel-export').addEventListener('click', () => { if (exporting) controller?.abort(); });
$('logout').addEventListener('click', () => { clearSession('로그아웃했습니다. 화면의 기록과 관리자 키를 지웠습니다.'); $('key').focus(); });
// Also clear data before a page can enter the browser's back/forward cache.
window.addEventListener('pagehide', () => clearSession('다시 접속해 주세요.'));
