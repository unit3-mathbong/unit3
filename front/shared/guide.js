export const character = {
 name:'단풍이',
 image:'/단풍이_디자인2.png?v=size-2'.normalize('NFC'),
 sideImage:'/단풍이_디자인1.png?v=size-2'.normalize('NFC'),
};
const sideImagePreload=new Image();sideImagePreload.src=character.sideImage;
const stories = {
  home:['안녕! 어서 와! 부산소프트웨어마이스터고등학교에 온 걸 환영해!','나는 학교 탐방 가이드, 단풍이야. 나와 함께 부산소마고를 탐방하지 않을래?','오늘 나랑 복도가서 볼링도 하고, 운동장에서 야구도 하고, 또 체육관에서 농구도 하자!', '출발할 준비 됐어?'],
  round1:['첫 번째 탐방 장소는 학교 복도! 화기애애한 분위기가 끊이질 않지.', '우린 여기서 볼링을 하면서 원의 성질을 찾아볼거야.','공 반지름은 둘레 ÷ 6이야. 핀 반지름은 6cm!','그 공으로 세 번 볼링을 해 보자! 공은 늘 가운데에서 출발하고, 화살표에서 옆으로 1cm 굴리면 뒷줄 핀에서는 5cm 옆으로 가. 1투구는 핀 10개, 2·3투구는 뒷줄 핀 하나만 남는 스페어야. 핀 좌표를 잘 보고 조준해 봐! 공 크기 정답 10점까지 총 40점에 도전!'],
  round2:['학교 운동장에 도착했어! 친구에게 가장 짧은 길로 공을 던져 보자.','너 혹시 피타고라스의 정리 알아?', '직각삼각형에서 가로² + 세로² = 빗변²인 성질말이야.','피타고라스의 정리를 이용해 길이를 찾아 공을 던져봐!'],
  round3:['마지막 장소는 부산소마고의 체육관이야! 학생들이 농구와 배드민턴을 즐기는 공간이지. 우리는 농구를 할거야.','수식에 p와 q를 입력해 봐. p는 꼭짓점의 좌우 위치, q는 최고 높이야.','출발점은 (0, 2)로 고정이야. 벽 위로, 천장 아래로 지나도록 조준하고 슛! 각 구간마다 기회는 세 번이야.'],
  finish:['학교 탐방 완료! 세 종목에서 수학을 찾아냈구나!','마지막으로, 오늘의 탐방 기록을 남길 수 있게 이름을 알려줄래? 등록 후 게임 종료를 누르고 정문으로 돌아가! 수고했어!'],
  rankings:['우리 학교 탐방객들의 기록이야! 다음에는 더 높은 점수에 도전해 볼까?'],
};
const guide=document.createElement('dialog');guide.id='cat-guide-layer';guide.setAttribute('aria-labelledby','cat-guide-title');guide.setAttribute('aria-describedby','cat-guide-speech');
const characterPanel=document.createElement('div');characterPanel.id='cat-guide';
const image=document.createElement('img');image.src=character.image;image.alt=character.name;
const bubble=document.createElement('div');const title=document.createElement('strong');title.id='cat-guide-title';title.textContent=character.name;
const speech=document.createElement('p');speech.id='cat-guide-speech';speech.setAttribute('aria-live','polite');
const progress=document.createElement('small');
const next=document.createElement('button');next.type='button';next.autofocus=true;
bubble.append(title,progress,speech,next);characterPanel.append(bubble,image);guide.append(characterPanel);document.body.append(guide);
let place='',index=0,complete=null;
function render(){
 const facingFront=index===0 || index===stories[place].length-1;
 image.src=facingFront?character.image:character.sideImage;
 image.alt=`${character.name} ${facingFront?'앞모습':'옆모습'}`;
 speech.textContent=stories[place][index];
 progress.textContent=`${index+1} / ${stories[place].length}`;
 next.textContent=index===stories[place].length-1?(place.startsWith('round')?'설명 끝! 게임 시작':'좋아, 준비됐어!'):'다음 설명 →';
}
next.onclick=()=>{
 if(index<stories[place].length-1){index++;render();return;}
 guide.close();
};
guide.addEventListener('keydown',event=>{if(event.repeat && ['Enter','Space'].includes(event.code))event.preventDefault();});
guide.addEventListener('close',()=>{
 if(guide.open)return;
 const resolve=complete;complete=null;resolve?.();
});
export function explain(current){
 if(guide.open)guide.close();
 const previous=complete;complete=null;previous?.();
 place=current;index=0;render();
 return new Promise((resolve,reject)=>{
  complete=resolve;
  try{guide.showModal();next.focus();}
  catch(error){complete=null;guide.close();reject(error);}
 });
}

try {
 let visitor=localStorage.getItem('sm-visitor');
 if(!visitor){visitor=crypto.randomUUID();localStorage.setItem('sm-visitor',visitor);}
 fetch('/api/visits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),visitor_id:visitor}),keepalive:true}).catch(()=>{});
} catch { /* Gameplay remains available if browser storage is disabled. */ }
