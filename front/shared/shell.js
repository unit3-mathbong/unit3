
import { explain } from './guide.js?v=danpoong-9';
import * as buddy from './buddy.js?v=danpoong-7';
import { track } from './track.js';

const names = ['볼링', '야구', '농구'];
const maxScores = [40, 30, 1050];
const formatDuration = ms => { const seconds = Math.floor(ms / 1000); return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`; };
const game = document.querySelector('#game');
const next = document.querySelector('#next');
const status = document.querySelector('#status');
const welcome = document.querySelector('#welcome');
const start = document.querySelector('#start');
const selection = document.querySelector('#location-selection');
let finishedRounds = new Set();
let opening = false;
const rankingScreen = document.querySelector('#ranking-screen');
const registrationScreen = document.querySelector('#registration-screen');
// Header wrapping and error messages change the available frame height.
const updateFrameHeight = () => {
  const top = document.querySelector('header').getBoundingClientRect().height + status.getBoundingClientRect().height;
  document.documentElement.style.setProperty('--shell-top', `${top}px`);
};
const shellResize = new ResizeObserver(updateFrameHeight);
shellResize.observe(document.querySelector('header'));
shellResize.observe(status);
updateFrameHeight();
const homeTitle = welcome.querySelector('h1').innerHTML;
const homeParagraphs = [...welcome.querySelectorAll('p')].map(p => p.textContent);
const rankingButton = document.createElement('button');
rankingButton.id = 'ranking-open';
rankingButton.textContent = '랭킹 보기';
start.after(rankingButton);
let completed = false;
let eligible = false;
let sessionId = sessionStorage.getItem('math-session');
let round = 1;
let recordId = null;
let recordProof = null;
async function api(path, body) {
  const response = await fetch(`/api${path}`, body === undefined ? {signal: AbortSignal.timeout(15000)} : {
    signal: AbortSignal.timeout(15000),
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) track('error', { path: path.replace(/[0-9a-f-]{36}/, ':id'), status: response.status });
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '요청 정보를 확인하지 못했어요. 다시 시도해 주세요.');
  return data;
}
async function show() {
  buddy.hide();
  const session = await api(`/sessions/${sessionId}`);
  eligible = session.summary != null;
  finishedRounds = new Set(session.results.map(result => result.round_no));
  selection.hidden = true;
  recordId = null;
  recordProof = null;
  next.hidden = true;
  status.textContent = '';
  if (finishedRounds.size === 3) {
    const enteringResults = !completed;
    completed = true;
    game.hidden = true;
    game.src = 'about:blank';
    welcome.hidden = true;
    // 등록 전에는 최종 점수와 이름 입력만, 등록 후에는 명예의 전당만 보여준다.
    registrationScreen.hidden = Boolean(session.registration);
    rankingScreen.hidden = !session.registration;
    document.querySelector('#progress').textContent = '전체 라운드 완료';
    if (session.registration) {
      await loadRankings();
      rankingScreen.scrollIntoView({block:'start'});
      return;
    }
    document.querySelector('#final-scores').textContent = session.results.map(r => `${names[r.round_no - 1]} ${r.score} / ${maxScores[r.round_no - 1]}`).join(' · ');
    document.querySelector('#final-total').textContent = session.summary ? `환산 ${Number(session.summary.total).toFixed(2)} / 300 · ${formatDuration(Number(session.summary.duration_ms))}` : '';
    document.querySelector('#registration-status').textContent = eligible ? '' : '이 기록은 랭킹에 등록할 수 없어요. 새 챌린지를 시작해 주세요.';
    document.querySelector('#register-submit').disabled = !eligible;
    document.querySelector('#final-nickname').disabled = !eligible;
    if (enteringResults) {
      await explain('finish');
      registrationScreen.scrollIntoView({block:'start'});
      document.querySelector('#final-nickname').focus({preventScroll:true});
    }
    return;
  }
  welcome.hidden = true;
  game.hidden = true;
  game.src = 'about:blank';
  registrationScreen.hidden = true;
  rankingScreen.hidden = true;
  selection.hidden = false;
  document.querySelector('#progress').textContent = `탐방 장소 선택 · ${finishedRounds.size} / 3 완료`;
  selection.querySelectorAll('button').forEach(button => {
    button.hidden = finishedRounds.has(Number(button.dataset.round));
    button.disabled = false;
  });
  selection.querySelector('button:not([hidden])')?.focus();
}
// 장소 선택 화면 단풍이를 누르면 좌우로 돈다. 연타 n번째는 n*2바퀴를 직전보다 1.1배 빠르게(25중첩까지) 돌고,
// 남은 바퀴가 줄수록 느려진다. 끝까지 돌면 초기화.
let spin = null;
selection.querySelector('.selection-guide img').onclick = event => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const count = Math.min(25, (spin?.count ?? 0) + 1);
  // 돌던 각도에서 이어 돈다. 0에서 다시 시작하면 누를 때마다 튄다.
  const from = spin ? (spin.from + (spin.to - spin.from) * (spin.anim.effect.getComputedTiming().progress ?? 1)) % 360 : 0;
  const to = count * 720;
  spin?.anim.cancel();
  const anim = event.currentTarget.animate(
    { transform: [`rotateY(${from}deg)`, `rotateY(${to}deg)`] },
    { duration: count * 2 / (2.5 * 1.1 ** (count - 1)) * 1000, easing: 'ease-out' },
  );
  anim.onfinish = () => { spin = null; };
  spin = { count, from, to, anim };
  track('mascot_spin', { count });
};
selection.querySelectorAll('button').forEach(button => {
  button.onclick = async () => {
    const selected = Number(button.dataset.round);
    if (opening || finishedRounds.has(selected)) return;
    opening = true;
    selection.querySelectorAll('button').forEach(item => { item.disabled = true; });
    try {
      round = selected;
      track('round_select', { round });
      // Load the selected game while its introduction is visible.
      game.src = `/round${round}/?session_id=${encodeURIComponent(sessionId)}`;
      await explain(`round${round}`);
      selection.hidden = true;
      game.hidden = false;
      document.querySelector('#progress').textContent = `${names[round - 1]} · ${finishedRounds.size} / 3 완료`;
      buddy.show(round);
      window.scrollTo({top:0,behavior:'instant'});
      game.focus({preventScroll:true});
    } catch (error) { status.textContent = error.message; }
    finally {
      opening = false;
      selection.querySelectorAll('button').forEach(item => { item.disabled = false; });
    }
  };
});

start.onclick = async () => {
  if (completed) { goHome(); return; }
  start.disabled = true;
  try {
    sessionId = (await api('/sessions', {})).id;
    sessionStorage.setItem('math-session', sessionId);
    track('session_start');
    await show();
  } catch (error) { status.textContent = error.message; }
  finally { start.disabled = false; }
};
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== game.contentWindow) return;
  // 버디 신호는 기록과 무관하다. 라운드 진행 가드 앞에서 갈라 보낸다.
  if (event.data?.type === 'buddy') {
    if (event.data.round === round) buddy.signal(event.data.mood, event.data.why);
    return;
  }
  // 게임 안 행동 기록. 큐는 셸에 있어서 iframe이 닫혀도 남는다.
  if (event.data?.type === 'track') {
    if (event.data.round === round) track(event.data.event, event.data.data, round);
    return;
  }
  if (event.data?.type !== 'round-complete' || event.data.round !== round) return;
  const sameRecord = recordId === event.data.recordId;
  recordId = event.data.recordId;
  recordProof = typeof event.data.proof === 'string' ? event.data.proof : sameRecord ? recordProof : null;
  next.textContent = '다음';
  // 각 게임이 자기 결과 화면에 '다음' 버튼을 갖고 있다. 헤더 버튼은 이동이 실패했을 때만 보여준다.
  if (event.data.advance === true && !next.disabled) next.click();
});
next.onclick = async () => {
  next.disabled = true;
  try {
    await api(`/sessions/${sessionId}/rounds/${round}`, {record_id: recordId, proof: recordProof});
    track('round_done', { round });
    await show();
  } catch (error) {
    status.textContent = `${error.message} 상단의 이동 버튼을 눌러 재시도할 수 있습니다.`;
    next.hidden = false;
    game.contentWindow?.postMessage({type:'round-transition-error', message:status.textContent}, location.origin);
    status.setAttribute('role','alert');
    status.scrollIntoView({block:'center'});
    next.focus({preventScroll:true});
  }
  finally { next.disabled = false; }
};
function goHome() {
  track('go_home', { completed });
  buddy.hide();
  completed = false;
  selection.hidden = true;
  finishedRounds = new Set();
  recordId = null;
  recordProof = null;
  sessionId = null;
  sessionStorage.removeItem('math-session');
  game.hidden = true;
  game.src = 'about:blank';
  next.hidden = true;
  rankingScreen.hidden = true;
  registrationScreen.hidden = true;
  document.querySelector('#registration-form').reset();
  welcome.hidden = false;
  welcome.querySelector('h1').innerHTML = homeTitle;
  welcome.querySelectorAll('p').forEach((p, i) => { p.textContent = homeParagraphs[i]; });
  start.textContent = '등교! 챌린지 시작 →';
  document.querySelector('#progress').textContent = '자유롭게 학교 탐방';
  status.textContent = '';
}
async function loadRankings() {
  const rows = document.querySelector('#ranking-rows');
  const message = document.querySelector('#ranking-status');
  const retry = document.querySelector('#ranking-retry');
  rows.replaceChildren();
  message.textContent = '랭킹을 불러오는 중...';
  retry.disabled = true;
  try {
    const { entries } = await api('/rankings');
    entries.forEach((entry, i) => {
      const row = document.createElement('tr');
      for (const value of [i + 1, entry.nickname, entry.bowling, entry.baseball, entry.basketball, Number(entry.total).toFixed(2), `${Math.floor(Number(entry.duration_ms) / 60000)}분 ${(Number(entry.duration_ms) % 60000 / 1000).toFixed(3)}초`]) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      rows.append(row);
    });
    message.textContent = entries.length ? '상위 100개 등록된 완주 기록' : '아직 완주 기록이 없습니다. 첫 기록에 도전해 보세요!';
  } catch (error) { message.textContent = `${error.message} 새로고침으로 다시 시도해 주세요.`; }
  finally { retry.disabled = false; }
}
rankingButton.onclick = () => { track('ranking_open'); welcome.hidden = true; rankingScreen.hidden = false; loadRankings(); };
document.querySelector('#ranking-retry').onclick = loadRankings;
document.querySelector('#ranking-home').onclick = goHome;
document.querySelector('#registration-form').onsubmit = async event => {
  event.preventDefault();
  const button = document.querySelector('#register-submit');
  if (button.disabled || !eligible) return;
  button.disabled = true;
  try {
    await api(`/sessions/${sessionId}/register`, {nickname: document.querySelector('#final-nickname').value.trim()});
    track('register');
    await show();
  } catch (error) { document.querySelector('#registration-status').textContent = error.message; }
  finally { button.disabled = !eligible; }
};
if (sessionId) show().catch(error => { status.textContent = `${error.message} 새 챌린지를 시작할 수 있습니다.`; });
else explain('home');
