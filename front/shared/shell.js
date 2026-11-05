
import { explain } from './guide.js?v=danpoong-3';
import * as buddy from './buddy.js?v=danpoong-3';

const names = ['볼링', '야구', '농구'];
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
  if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : '요청 정보를 확인하지 못했어요. 다시 시도해 주세요.');
  return data;
}
async function show() {
  buddy.hide();
  const session = await api(`/sessions/${sessionId}`);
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
    registrationScreen.hidden = false;
    rankingScreen.hidden = false;
    await loadRankings();
    document.querySelector('#final-scores').textContent = session.results.map(r => `${names[r.round_no - 1]} ${r.score}점`).join(' · ');
    document.querySelector('#registration-form').hidden = Boolean(session.registration);
    document.querySelector('#finish-home').hidden = !session.registration;
    document.querySelector('#registration-status').textContent = session.registration ? `${session.registration.nickname}님의 랭킹이 등록되었습니다.` : '이름을 한 번 등록하면 세 라운드 결과가 함께 기록됩니다.';
    welcome.querySelector('h1').textContent = '3라운드 완주!';
    welcome.querySelectorAll('p')[0].textContent = session.results.map(r => `${names[r.round_no - 1]} ${r.score}점`).join(' · ');
    welcome.querySelectorAll('p')[1].textContent = '각 게임의 원래 점수 기준으로 기록했습니다.';
    start.textContent = '메인으로 나가기';
    document.querySelector('#progress').textContent = '전체 라운드 완료';
    if (enteringResults) {
      await explain('finish');
      registrationScreen.scrollIntoView({block:'start'});
      document.querySelector(session.registration ? '#finish-home' : '#final-nickname').focus({preventScroll:true});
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
selection.querySelectorAll('button').forEach(button => {
  button.onclick = async () => {
    const selected = Number(button.dataset.round);
    if (opening || finishedRounds.has(selected)) return;
    opening = true;
    selection.querySelectorAll('button').forEach(item => { item.disabled = true; });
    try {
      round = selected;
      await explain(`round${round}`);
      selection.hidden = true;
      game.hidden = false;
      document.querySelector('#progress').textContent = `${names[round - 1]} · ${finishedRounds.size} / 3 완료`;
      game.src = `/round${round}/`;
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
      for (const value of [i + 1, entry.nickname, entry.bowling, entry.baseball, entry.basketball, Number(entry.total).toFixed(2), `${(Number(entry.duration_ms) / 1000).toFixed(3)}초`]) {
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
rankingButton.onclick = () => { welcome.hidden = true; rankingScreen.hidden = false; loadRankings(); };
document.querySelector('#ranking-retry').onclick = loadRankings;
document.querySelector('#ranking-home').onclick = goHome;
document.querySelector('#finish-home').onclick = goHome;
document.querySelector('#registration-form').onsubmit = async event => {
  event.preventDefault();
  const button = document.querySelector('#register-submit');
  if (button.disabled) return;
  button.disabled = true;
  try {
    await api(`/sessions/${sessionId}/register`, {nickname: document.querySelector('#final-nickname').value.trim()});
    await show();
  } catch (error) { document.querySelector('#registration-status').textContent = error.message; }
  finally { button.disabled = false; }
};
if (sessionId) show().catch(error => { status.textContent = `${error.message} 새 챌린지를 시작할 수 있습니다.`; });
else explain('home');
