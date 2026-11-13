import { track } from './track.js';
export const character = {
 name:'단풍이',
 image:'/danpung-front.png',
 sideImage:'/danpung-side.png',
 sportImages:{round1:'/단풍이 볼링.png',round2:'/단풍이 야구.png',round3:'/단풍이 농구.png'},
};
for(const src of [character.sideImage,...Object.values(character.sportImages)])new Image().src=src;
const stories = {
  home:['어서 와라옹! 부산소프트웨어마이스터고등학교에 온 걸 환영한다옹!','나는 학교 탐방 가이드, 단풍이다옹. 나와 함께 부산소마고를 탐방하자옹~','오늘 나와 탐방할 곳은 복도, 운동장, 체육관이다옹.', '아! 그리고 탐방 장소에서 다양한 스포츠를 즐길거다옹.', '출발할 준비 됐냐옹?'],
  round1:['여기는 학교 복도! 화기애애한 분위기가 끊이질 않는다옹.','여기서 즐길 스포츠는 볼링이다옹! 볼링으로 원의 성질을 찾자옹.','먼저 주어진 공의 둘레로 반지름을 구해 보아라옹.','그런 다음, 공을 굴려서 모든 핀을 쓰러트리라옹!','시점 변경 버튼으로 위에서 볼 수도 있다옹! 핀 좌표를 보고 조준해 봐라옹.'],
  round2:['학교 운동장에 도착했다옹! 점심시간에 학생들이 축구를 즐기는 장소다옹.','우리는 야구를 할거다옹. 1루수 친구에게 송구하는 간단한 게임이다옹~','집사는 피타고라스의 정리 아나옹?', '직각삼각형에서 가로² + 세로² = 빗변²인 성질말이다옹~','피타고라스의 정리를 이용해 길이를 찾아 공을 던져봐라옹!'],
  round3:['이번 장소는 가락관이라고 불리는 체육관이다옹! 학생들이 농구와 배드민턴을 즐기는 공간이다옹.','아 물론, 우리는 농구를 할거다옹~','수식에 p와 q를 입력해 봐라옹.','p는 꼭짓점의 좌우 위치, q는 최고 높이다옹!','수비수 위로, 천장 아래로 지나도록 조준하고 슛! 각 구간마다 기회는 세 번이다옹!'],
  finish:['학교 탐방을 완료했다옹! 3곳의 탐방 장소들에서 수학을 찾아냈다옹~','마지막으로, 오늘의 탐방 기록을 남길 수 있게 집사의 이름을 알려달라옹~','등록하면 명예의 전당으로 간다옹! 수고했다옹!'],
  rankings:['우리 학교 탐방객들의 기록이다옹! 다음에는 더 높은 점수에 도전해 볼까옹?'],
};
const guide=document.createElement('dialog');guide.id='cat-guide-layer';guide.setAttribute('aria-labelledby','cat-guide-title');guide.setAttribute('aria-describedby','cat-guide-speech');
const characterPanel=document.createElement('div');characterPanel.id='cat-guide';
const image=document.createElement('img');image.src=character.image;image.alt=character.name;
const bubble=document.createElement('div');const title=document.createElement('strong');title.id='cat-guide-title';title.textContent=character.name;
const speech=document.createElement('p');speech.id='cat-guide-speech';speech.setAttribute('aria-live','polite');
// 타이핑: 아직 안 나온 글자도 hidden으로 자리를 잡아 말풍선 크기가 안 흔들린다.
// 화면낭독기는 글자마다 읽지 않도록 전체 문장(srSpeech)만 듣는다.
const typed=document.createElement('span'),untyped=document.createElement('span'),srSpeech=document.createElement('span');
typed.setAttribute('aria-hidden','true');untyped.setAttribute('aria-hidden','true');untyped.style.visibility='hidden';
srSpeech.style.cssText='position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
speech.append(typed,untyped,srSpeech);
const TYPE_MS=40;
const progress=document.createElement('small');
const next=document.createElement('button');next.type='button';next.autofocus=true;
// 건너뛰기는 Esc와 같다: 남은 대사 없이 닫고 다음 단계로 넘긴다. '다음' 연타에 안 걸리게 반대편 구석에 둔다.
const skip=document.createElement('button');skip.type='button';skip.id='cat-guide-skip';skip.textContent='건너뛰기 ≫';skip.onclick=()=>guide.close();
const artwork=document.createElement('figure');artwork.className='cat-guide-artwork';artwork.append(image);
bubble.append(title,skip,progress,speech,next);characterPanel.append(bubble,artwork);guide.append(characterPanel);document.body.append(guide);
let place='',index=0,complete=null;
let turning=false,turnAnimation=null,turnGeneration=0,turnTarget=0,typeTimer=null;
function showText(text,count){typed.textContent=text.slice(0,count);untyped.textContent=text.slice(count);}
function finishTyping(){clearInterval(typeTimer);typeTimer=null;const text=stories[place][index];showText(text,text.length);}
function resetTurn(){
 turnGeneration++;
 turnAnimation?.cancel();
 turnAnimation=null;
 turning=false;
 next.disabled=false;
}
function render(type=true){renderImage();renderText(type);}
function renderImage(){
 const facingFront=index===0 || index===stories[place].length-1;
 const sportImage=character.sportImages[place];
 image.src=sportImage??(facingFront?character.image:character.sideImage);
 image.alt=`${character.name} ${sportImage?'운동복 차림':facingFront?'앞모습':'옆모습'}`;
}
function renderText(type=true){
 const text=stories[place][index];
 srSpeech.textContent=text;
 finishTyping();
 if(type && !window.matchMedia('(prefers-reduced-motion: reduce)').matches){
  let count=0;showText(text,0);
  typeTimer=setInterval(()=>{showText(text,++count);if(count>=text.length){clearInterval(typeTimer);typeTimer=null;}},TYPE_MS);
 }
 progress.textContent=`${index+1} / ${stories[place].length}`;
 skip.hidden=index===stories[place].length-1;
 next.textContent=index===stories[place].length-1?(place.startsWith('round')?'설명 끝! 게임 시작':'좋아, 준비됐어!'):'다음 설명 →';
}
next.onclick=async()=>{
 // 회전·타이핑 중 클릭: 애니메이션만 즉시 끝내고 도착 상태를 보여준다. 다음 클릭에서 다음 대사로 간다.
 if(turning){const target=turnTarget;resetTurn();if(target==='close')guide.close();else{index=target;render(false);}return;}
 if(typeTimer){finishTyping();return;}
 const last=index===stories[place].length-1;
 const advance=()=>{if(last)guide.close();else{index++;render();}};
 if(window.matchMedia('(prefers-reduced-motion: reduce)').matches || !image.animate){advance();return;}
 turning=true;
 turnTarget=last?'close':index+1;
 // 글자는 회전 시작과 동시에 타이핑. 그림은 옆면이 보일 때 바꿔야 자세 변화가 안 튄다.
 if(!last){index=turnTarget;renderText();}
 const generation=++turnGeneration;
 try{
   if(last){
    image.src=character.sportImages[place]??character.sideImage;
    turnAnimation=image.animate([
     {transform:'translate(0,0) scale(1)',opacity:1},
     {transform:'translate(-18px,-25px) scale(.85)',opacity:1,offset:.3},
     {transform:'translate(-65px,-115px) scale(.25)',opacity:0},
    ],{duration:700,easing:'ease-in',fill:'forwards'});
    await turnAnimation.finished;
    if(generation!==turnGeneration)return;
    guide.close();
    return;
   }
  // Swap the artwork edge-on, so both identical and changing poses make a full turn.
  turnAnimation=image.animate([
   {transform:'perspective(700px) translateY(0) rotateY(0deg) rotateZ(0deg) scale(1)'},
   {transform:'perspective(700px) translateY(-12px) rotateY(270deg) rotateZ(-4deg) scale(1.06)'},
  ],{duration:420,easing:'cubic-bezier(.45,0,.65,1)',fill:'forwards'});
  await turnAnimation.finished;
  if(generation!==turnGeneration)return;
  renderImage();
  turnAnimation.cancel();
  turnAnimation=image.animate([
   {transform:'perspective(700px) translateY(-12px) rotateY(270deg) rotateZ(-4deg) scale(1.06)'},
   {transform:'perspective(700px) translateY(0) rotateY(360deg) rotateZ(0deg) scale(1)'},
  ],{duration:260,easing:'cubic-bezier(.2,.7,.3,1)',fill:'forwards'});
  await turnAnimation.finished;
  if(generation!==turnGeneration)return;
  resetTurn();
  if(last)guide.close();
 }catch(error){
  if(generation!==turnGeneration)return;
  resetTurn();
  if(error.name!=='AbortError')console.error('Character transition failed',error);
 }
};
guide.addEventListener('keydown',event=>{if(event.repeat && ['Enter','Space'].includes(event.code))event.preventDefault();});
guide.addEventListener('close',()=>{
 if(guide.open)return;
 resetTurn();
 const resolve=complete;complete=null;resolve?.();
});
export function explain(current){
 resetTurn();
 if(guide.open)guide.close();
 const previous=complete;complete=null;previous?.();
 place=current;index=0;render();
 guide.dataset.place=current;
 track('guide_open',{place:current});
 const opened=performance.now();
 return new Promise((resolve,reject)=>{
  complete=()=>{track('guide_close',{place:current,pages:index+1,read_ms:Math.round(performance.now()-opened)});resolve();};
  try{guide.showModal();next.focus();}
  catch(error){complete=null;guide.close();reject(error);}
 });
}

try {
 let visitor=localStorage.getItem('sm-visitor');
 if(!visitor){visitor=crypto.randomUUID();localStorage.setItem('sm-visitor',visitor);}
 fetch('/api/visits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:crypto.randomUUID(),visitor_id:visitor}),keepalive:true}).catch(()=>{});
} catch { /* Gameplay remains available if browser storage is disabled. */ }
