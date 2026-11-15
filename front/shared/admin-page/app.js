import {setupReset} from './reset.js';
let token = '', busy = false;
let generation = 0, requestId = 0, page = 1, totalPages = 0;
let exporting = false, exportId = 0;
const status = document.querySelector('#status');
const pageInput = document.querySelector('#page-number');
const filter = document.querySelector('#hide-stale');
const pageError = document.querySelector('#page-error');
const exportButton = document.querySelector('#export');
const exportStatus = document.querySelector('#export-status');
const range = {start: document.querySelector('#log-start'), end: document.querySelector('#log-end')};
function logQuery() {
  const query = new URLSearchParams({hide_stale: filter.checked});
  // datetime-local has no zone; this dashboard works in KST throughout.
  for (const [key, input] of Object.entries(range)) if (input.value) query.set(key, `${input.value.slice(0, 16)}:00+09:00`);
  return query;
}
const rangeText = () => range.start.value || range.end.value
  ? ` · 시작 시각 ${range.start.value.replace('T', ' ') || '처음'} ~ ${range.end.value.replace('T', ' ') || '현재'}` : '';
function clearPageError() {
  pageError.textContent = '';
  pageInput.removeAttribute('aria-invalid');
}
function renderPagination(preserveDraft = false) {
  document.querySelector('#previous').disabled = busy || page <= 1 || !totalPages;
  document.querySelector('#next').disabled = busy || page >= totalPages || !totalPages;
  pageInput.disabled = !totalPages;
  if (!totalPages || !preserveDraft) pageInput.value = totalPages ? String(page) : '0';
  document.querySelector('#page-total').textContent = totalPages;
  document.querySelector('#logs').setAttribute('aria-busy', String(busy));
}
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
async function refresh({automatic = false, preserveDraft = true} = {}) {
  if (!token || (automatic && busy)) return;
  busy=true;
  const requestGeneration=generation;
  const currentRequest=++requestId;
  renderPagination(true);
  try {
    const response=await fetch(`/api/admin/stats?page=${page}&${logQuery()}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:AbortSignal.timeout(15000)});
    const data=await response.json();
    if(!response.ok) throw new Error(data.detail || '통계를 불러오지 못했습니다. 다시 시도해 주세요.');
    if (!token || requestGeneration!==generation || currentRequest!==requestId) return;
    document.querySelector('#dashboard').hidden=false;
    page=data.pagination.page;
    totalPages=data.pagination.total === 0 ? 0 : data.pagination.total_pages;
    document.querySelector('#log-count').textContent=`최신순 · 페이지당 100개 · 총 ${data.pagination.total}개 · 현재 ${totalPages ? page : 0} / ${totalPages}페이지`;
    const metrics=[['고유 방문 브라우저',data.visitors],['누적 방문 횟수',data.visits],['게임 시작',data.starts],['완주',data.completions],['랭킹 등록',data.registrations],['완주율',data.starts?`${(data.completions/data.starts*100).toFixed(1)}%`:'—'],['평균 완주 시간',data.average_seconds===null?'—':`${Math.round(data.average_seconds)}초`]];
    document.querySelector('#metrics').replaceChildren(...metrics.map(([label,value])=>{const el=document.createElement('article');el.textContent=label;const strong=document.createElement('strong');strong.textContent=value;el.append(strong);return el;}));
    table('#rounds',['라운드','완료 횟수','평균 원점수'],data.rounds.map(r=>[r.round_no,r.completions,Number(r.average_score).toFixed(2)]));
    table('#days',['날짜','방문 횟수','고유 브라우저'],data.days.map(d=>[d.day,d.visits,d.visitors]));
    table('#logs',['게임 ID','시작 시각 (KST)','완주 시각 (KST)','진행','총점 / 300','소요 시간'],data.logs.map(l=>[l.id,time(l.started_at),time(l.finished_at),l.next_round===4?'완주':`${l.next_round}라운드`,l.total == null ? '—' : `${Number(l.total).toFixed(2)}점${l.finished_at ? '' : ' (현재)'}`,`${duration(l.duration_ms)}${l.finished_at ? '' : ' (경과)'}`]));
    if (!data.pagination.total) {
      const empty=document.createElement('p');
      empty.textContent='표시할 게임 로그가 없습니다.';
      document.querySelector('#logs').replaceChildren(empty);
    }
    // Polling must not replace a page number the operator is still typing.
    const keepDraft=preserveDraft && document.activeElement===pageInput;
    if (!keepDraft || !totalPages) clearPageError();
    renderPagination(keepDraft);
    status.textContent=`최근 갱신: ${time(data.updated_at)} · DB 연결 정상`;
  } catch(error){if(requestGeneration===generation && currentRequest===requestId)status.textContent=error.name==='TimeoutError'?'서버 응답이 지연됩니다. 다시 시도해 주세요.':`통계 조회 실패: ${error.message}`;} finally{if(currentRequest===requestId){busy=false;renderPagination(true);}}
}
document.querySelector('#login').onsubmit=e=>{e.preventDefault();if(busy)return;generation++;token=document.querySelector('#key').value;document.querySelector('#key').value='';refresh();};
document.querySelector('#refresh').onclick=refresh;
document.querySelector('#logout').onclick=()=>{generation++;requestId++;exportId++;token='';busy=false;exporting=false;exportButton.disabled=false;exportButton.textContent='JSON 다운로드';exportStatus.textContent='';range.start.value=range.end.value='';page=1;totalPages=0;clearPageError();renderPagination();document.querySelector('#dashboard').hidden=true;for(const id of ['metrics','rounds','days','logs'])document.getElementById(id).replaceChildren();status.textContent='로그아웃했습니다.';};
function navigate(target) {
  page=target;
  clearPageError();
  pageInput.value=String(page);
  refresh({preserveDraft:false});
}
filter.onchange=range.start.onchange=range.end.onchange=()=>navigate(1);
document.querySelector('#previous').onclick=()=>{if(!busy && page>1)navigate(page-1);};
document.querySelector('#next').onclick=()=>{if(!busy && page<totalPages)navigate(page+1);};
pageInput.oninput=clearPageError;
document.querySelector('#pagination').onsubmit=e=>{
  e.preventDefault();
  if(!totalPages)return;
  const value=pageInput.value.trim();
  const target=Number(value);
  if(!/^\d+$/.test(value) || !Number.isSafeInteger(target) || target<1 || target>totalPages){
    pageError.textContent=`1부터 ${totalPages}까지의 정수 페이지 번호를 입력해 주세요.`;
    pageInput.setAttribute('aria-invalid','true');
    pageInput.focus();
    return;
  }
  navigate(target);
};
exportButton.onclick=async()=>{
  if(!token || exporting)return;
  const currentExport=++exportId;
  const requestGeneration=generation;
  const hideStale=filter.checked, query=logQuery(), rangeLabel=rangeText();
  exporting=true;exportButton.disabled=true;exportButton.textContent='JSON 준비 중…';
  exportStatus.textContent='선택한 조건의 전체 로그를 준비하고 있습니다.';
  try {
    const response=await fetch(`/api/admin/export?${query}`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store',signal:AbortSignal.timeout(60000)});
    const data=await response.json();
    if(!response.ok)throw new Error(data.detail || '다운로드하지 못했습니다. 다시 시도해 주세요.');
    if(requestGeneration!==generation || currentExport!==exportId)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='sm-exhibition-stats.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    exportStatus.textContent=`전체 로그 JSON 다운로드를 시작했습니다. (6시간 초과 진행 중 로그 ${hideStale?'숨김':'포함'}${rangeLabel})`;
  } catch(error) {
    if(requestGeneration===generation && currentExport===exportId)exportStatus.textContent=error.name==='TimeoutError'?'다운로드 응답이 지연됩니다. 다시 시도해 주세요.':`JSON 다운로드 실패: ${error.message}`;
  } finally {
    if(currentExport===exportId){exporting=false;exportButton.disabled=false;exportButton.textContent='JSON 다운로드';}
  }
};
setInterval(()=>{if(!document.hidden)refresh({automatic:true});},30000);
setupReset(()=>token,refresh);
const definitions=document.createElement('section');
definitions.innerHTML='<h2>방문 지표는 무엇인가요?</h2><p><b>고유 방문 브라우저 수</b>: 방문 기록에 있는 서로 다른 익명 브라우저 ID의 수입니다. 같은 브라우저로 여러 번 방문해도 1개입니다. 공용 태블릿의 여러 사람은 1개로, 한 사람이 다른 브라우저를 쓰면 여러 개로 집계될 수 있어 실제 방문 인원과는 다릅니다. 브라우저 저장 데이터를 지우면 새로운 ID가 생성됩니다.</p><p><b>누적 방문 횟수</b>: 게임 메인 문서를 불러온 총 횟수입니다. 재접속과 새로고침은 각각 1회 추가됩니다. 게임 안에서 라운드를 이동하거나 메인으로 돌아가는 동작과 관리자 페이지 접속은 추가되지 않습니다.</p>';
document.querySelector('#metrics').after(definitions);
