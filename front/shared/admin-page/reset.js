export function setupReset(getToken, refresh) {
  const section=document.createElement('section');
  section.innerHTML='<h2>DB 초기화</h2><p>통합·종목별 랭킹, 게임 기록, 방문 통계와 로그를 모두 삭제합니다. 관리자 비밀번호와 게임 문제 설정은 유지됩니다. 진행 중인 게임은 중단하고 새로 시작해야 합니다.</p><button id="reset-open" type="button">랭킹 및 로그 초기화</button>';
  document.querySelector('#dashboard').append(section);
  const dialog=document.createElement('dialog');
  dialog.innerHTML='<form id="reset-form"><h2>정말 삭제하시겠습니까?</h2><p>삭제한 기록은 복구할 수 없습니다. 필요한 통계는 먼저 JSON으로 내려받으세요.</p><label>계속하려면 <b>초기화</b>를 입력하세요.<input id="reset-confirm" autocomplete="off" required></label><p id="reset-message" role="status"></p><button type="button" id="reset-cancel">취소</button><button id="reset-submit" type="submit">모든 기록 삭제</button></form>';
  document.body.append(dialog);
  let deleting=false;
  const message=dialog.querySelector('#reset-message');
  section.querySelector('button').onclick=()=>{dialog.querySelector('form').reset();message.textContent='';dialog.showModal();};
  dialog.querySelector('#reset-cancel').onclick=()=>dialog.close();
  dialog.addEventListener('cancel',e=>{if(deleting)e.preventDefault();});
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault();if(deleting)return;
    if(dialog.querySelector('input').value!=='초기화'){message.textContent='초기화를 정확히 입력해 주세요.';return;}
    deleting=true;dialog.querySelectorAll('button,input').forEach(el=>el.disabled=true);
    try{
      const r=await fetch('/api/admin/reset',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${getToken()}`},body:JSON.stringify({confirmation:'초기화'})});
      const data=await r.json();if(!r.ok)throw new Error(data.detail || '삭제에 실패했습니다.');
      dialog.close();await refresh();
      document.querySelector('#status').textContent='랭킹·게임 기록·방문 통계 초기화 완료. 이후 방문과 게임부터 다시 집계됩니다.';
    }catch(error){message.textContent=error.message;}
    finally{deleting=false;dialog.querySelectorAll('button,input').forEach(el=>el.disabled=false);}
  };
}
