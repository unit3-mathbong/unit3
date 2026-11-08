import {setupReset} from './reset.js';
let token = '', snapshot = null, busy = false;
let generation = 0;
const status = document.querySelector('#status');
function table(id, headings, rows) {
  const table = document.createElement('table');
  const head = document.createElement('tr');
  headings.forEach(value => {const cell=document.createElement('th');cell.textContent=value;head.append(cell);});
  table.append(head);
  rows.forEach(row => {const tr=document.createElement('tr');row.forEach(value=>{const td=document.createElement('td');td.textContent=value ?? '—';tr.append(td);});table.append(tr);});
  document.querySelector(id).replaceChildren(table);
}
const time = value => value ? new Date(value+'Z').toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}) : '진행 중';
const duration = value => {
  if (value === null || value === undefined) return '—';
  const seconds = Math.max(0, Math.floor(Number(value) / 1000));
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}시간 ` : ''}${Math.floor(seconds % 3600 / 60)}분 ${seconds % 60}초`;
};
async function refresh() {
  if (!token || busy) return;
  busy=true;
  const requestGeneration=generation;
  try {
    const response=await fetch('/api/admin/stats',{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:AbortSignal.timeout(15000)});
    const data=await response.json();
    if(!response.ok) throw new Error(data.detail);
    if (!token || requestGeneration!==generation) return;
    snapshot=data;document.querySelector('#dashboard').hidden=false;
    const metrics=[['고유 방문 브라우저',data.visitors],['누적 방문 횟수',data.visits],['게임 시작',data.starts],['완주',data.completions],['랭킹 등록',data.registrations],['완주율',data.starts?`${(data.completions/data.starts*100).toFixed(1)}%`:'—'],['평균 완주 시간',data.average_seconds===null?'—':`${Math.round(data.average_seconds)}초`]];
    document.querySelector('#metrics').replaceChildren(...metrics.map(([label,value])=>{const el=document.createElement('article');el.textContent=label;const strong=document.createElement('strong');strong.textContent=value;el.append(strong);return el;}));
    table('#rounds',['라운드','완료 횟수','평균 원점수'],data.rounds.map(r=>[r.round_no,r.completions,Number(r.average_score).toFixed(2)]));
    table('#days',['날짜','방문 횟수','고유 브라우저'],data.days.map(d=>[d.day,d.visits,d.visitors]));
    table('#logs',['게임 ID','시작 시각 (KST)','완주 시각 (KST)','진행','총점 / 300','소요 시간'],data.logs.map(l=>[l.id,time(l.started_at),time(l.finished_at),l.next_round===4?'완주':`${l.next_round}라운드`,l.total == null ? '—' : `${Number(l.total).toFixed(2)}점${l.finished_at ? '' : ' (현재)'}`,`${duration(l.duration_ms)}${l.finished_at ? '' : ' (경과)'}`]));
    status.textContent=`최근 갱신: ${time(data.updated_at)} · DB 연결 정상`;
  } catch(error){if(requestGeneration===generation)status.textContent=error.name==='TimeoutError'?'서버 응답이 지연됩니다. 다시 시도해 주세요.':error.message;} finally{busy=false;}
}
document.querySelector('#login').onsubmit=e=>{e.preventDefault();if(busy)return;generation++;token=document.querySelector('#key').value;document.querySelector('#key').value='';refresh();};
document.querySelector('#refresh').onclick=refresh;
document.querySelector('#logout').onclick=()=>{generation++;token='';snapshot=null;document.querySelector('#dashboard').hidden=true;for(const id of ['metrics','rounds','days','logs'])document.getElementById(id).replaceChildren();status.textContent='로그아웃했습니다.';};
document.querySelector('#export').onclick=()=>{if(!snapshot)return;const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='sm-exhibition-stats.json';a.click();URL.revokeObjectURL(url);};
setInterval(()=>{if(!document.hidden)refresh();},30000);
setupReset(()=>token,refresh);
const definitions=document.createElement('section');
definitions.innerHTML='<h2>방문 지표는 무엇인가요?</h2><p><b>고유 방문 브라우저 수</b>: 방문 기록에 있는 서로 다른 익명 브라우저 ID의 수입니다. 같은 브라우저로 여러 번 방문해도 1개입니다. 공용 태블릿의 여러 사람은 1개로, 한 사람이 다른 브라우저를 쓰면 여러 개로 집계될 수 있어 실제 방문 인원과는 다릅니다. 브라우저 저장 데이터를 지우면 새로운 ID가 생성됩니다.</p><p><b>누적 방문 횟수</b>: 게임 메인 문서를 불러온 총 횟수입니다. 재접속과 새로고침은 각각 1회 추가됩니다. 게임 안에서 라운드를 이동하거나 메인으로 돌아가는 동작과 관리자 페이지 접속은 추가되지 않습니다.</p>';
document.querySelector('#metrics').after(definitions);
