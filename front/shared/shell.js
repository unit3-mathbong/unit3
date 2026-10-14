
import { explain } from './guide.js?v=danpoong-2';

const names = ['볼링', '야구', '농구'];
const game = document.querySelector('#game');
const next = document.querySelector('#next');
const status = document.querySelector('#status');
const welcome = document.querySelector('#welcome');
const start = document.querySelector('#start');
const rankingScreen = document.querySelector('#ranking-screen');
const registrationScreen = document.querySelector('#registration-screen');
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
async function api(path, body) {
  const response = await fetch(`/api${path}`, body === undefined ? {} : {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.detail || '서버에 연결할 수 없습니다.');
  return data;
}
async function show() {
  const session = await api(`/sessions/${sessionId}`);
  round = session.next_round;
  recordId = null;
  next.hidden = true;
  status.textContent = '';
  if (round === 4) {
    const enteringResults = !completed;
    completed = true;
    game.hidden = true;
    game.src = 'about:blank';
    welcome.hidden = true;
    registrationScreen.hidden = false;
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
  game.hidden = false;
  document.querySelector('#progress').textContent = `${round} / 3 ROUND · ${names[round - 1]}`;
  // Do not mount a game (or start its timers) until the introduction ends.
  game.src = 'about:blank';
  await explain(`round${round}`);
  game.src = `/round${round}/`;
  game.focus();
}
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
  if (event.origin !== location.origin || event.source !== game.contentWindow || event.data?.type !== 'round-complete' || event.data.round !== round) return;
  recordId = event.data.recordId;
  next.textContent = round === 3 ? '전체 결과 · 랭킹 등록 →' : `${round + 1}라운드 ${names[round]} →`;
  next.hidden = false;
  if (event.data.advance === true && !next.disabled) next.click();
});
next.onclick = async () => {
  next.disabled = true;
  try {
    await api(`/sessions/${sessionId}/rounds/${round}`, {record_id: recordId});
    await show();
  } catch (error) { status.textContent = `${error.message} 다시 눌러 재시도할 수 있습니다.`; }
  finally { next.disabled = false; }
};
function goHome() {
  completed = false;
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
  document.querySelector('#progress').textContent = '볼링 → 야구 → 농구';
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
      for (const value of [i + 1, entry.nickname, entry.bowling, entry.baseball, entry.basketball, Number(entry.total).toFixed(2)]) {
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
