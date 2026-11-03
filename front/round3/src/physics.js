export const radius = .24;
export const rounds = [
    { x:9, y:3.5, rim:.62, preview:9, name:'수비벽 너머', obstacles:[{ x:4, width:.6, bottom:0, top:4.8 }] },
    { x:11, y:4.5, rim:.54, preview:6, name:'높이의 딜레마', obstacles:[{ x:4, width:.6, bottom:0, top:5.2 }, { x:6, width:2, bottom:7.2, top:Infinity }] },
    { x:13, y:4, rim:.48, preview:4, name:'마지막 틈새', obstacles:[{ x:5, width:.6, bottom:0, top:5.6 }, { x:7, width:2, bottom:7.3, top:Infinity }, { x:10, width:.6, bottom:0, top:4.9 }] },
  ];
export const height = (x,a,b,c=2) => a*x*x+b*x+c;

export const rimRadius = .055;
function motionRandom(seed,index) {
  let value=(seed^Math.imul(index+1,0x9e3779b9))>>>0;
  value=Math.imul(value^(value>>>16),0x7feb352d)>>>0;
  value=Math.imul(value^(value>>>15),0x846ca68b)>>>0;
  return ((value^(value>>>16))>>>0)/4294967296;
}
export function defenderBox(defender, t) {
  const seed=defender.motionSeed, segment=Math.floor(Math.max(0,t)/.85);
  const u=Math.max(0,t)/.85-segment;
  const low=Math.max(defender.minX,defender.x-defender.travel), high=Math.min(defender.maxX,defender.x+defender.travel);
  const start=motionRandom(seed,segment), end=motionRandom(seed,segment+1);
  const x=low+(high-low)*(start+(end-start)*u*u*(3-2*u));
  const window=Math.floor(Math.max(0,t)/2.4);
  const age=t-window*2.4-(.1+motionRandom(seed,window*3+1000000)*1.1);
  const duration=.85+motionRandom(seed,window*3+1000001)*.3;
  const peak=defender.jumpHeight*(.85+.3*motionRandom(seed,window*3+1000002));
  const lift=age>=0&&age<duration?peak*Math.sin(Math.PI*age/duration):0;
  return {x,width:defender.width,bottom:lift,top:lift+defender.height,kind:'wall',bounce:.55};
}
const dt = 1 / 480;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The same fixed-step solver runs on the server. Small steps prevent tunnelling
// at the maximum supported shot speed; contacts are resolved on every step.
export function simulateShot(a, b, level, record = true, startTime = 0) {
  const gravity = -2 * a * 6.25 ** 2;
  const boxes = [...level.obstacles.map(box => ({ ...box, kind: 'wall', bounce: .55 })),
    { x: level.x + 32/49, width: 12/49, bottom: level.y - 11/49, top: level.y + 75/49, kind: 'board', bounce: .72 }];
  let x = 0, y = 2, vx = 6.25, vy = b * 6.25;
  let success = false, perfect = false, bank = false, rimHit = false, deflected = false, dead = false, scoredAt = Infinity;
  let end = 15.5, settled = 0;
  const frames = [], contacts = [];
  function contact(nx, ny, depth, bounce, kind, t) {
    x += nx * (depth + 1e-8); y += ny * (depth + 1e-8);
    const velocity = vx * nx + vy * ny;
    if (velocity >= 0) return;
    vx -= (1 + bounce) * velocity * nx;
    vy -= (1 + bounce) * velocity * ny;
    if (!success && !dead) {
      if (kind === 'board') bank = true;
      if (kind === 'rim') rimHit = true;
      // 수비수와 장애물은 슛을 끝내지 않는다. 맞고 튄 공도 골대로 떨어지면 득점이고,
      // 대신 점수를 절반만 준다. 바닥과 좌우 경계는 그대로 그 자리에서 끝이다.
      if (kind === 'wall') deflected = true;
      if (kind === 'floor' || kind === 'boundary') dead = true;
    }
    if (record) contacts.push({ t, x, y, nx, ny, vx, vy, kind });
  }
  for (let step = 0; step <= 9600; step++) {
    const t = step * dt, oldX = x, oldY = y;
    const movingBoxes=(level.defenders || []).map(defender=>defenderBox(defender,t+startTime));
    x += vx * dt; y += vy * dt - gravity * dt * dt / 2; vy -= gravity * dt;
    for (let pass = 0; pass < 3; pass++) {
      for (const box of [...boxes,...movingBoxes]) {
        const cx = clamp(x, box.x, box.x + box.width), cy = clamp(y, box.bottom, box.top);
        const dx = x - cx, dy = y - cy, distance = Math.hypot(dx, dy);
        if (distance >= radius) continue;
        if (distance > 1e-10) contact(dx/distance, dy/distance, radius-distance, box.bounce, box.kind, t);
        else {
          const sides = [[x-box.x,-1,0],[box.x+box.width-x,1,0],[y-box.bottom,0,-1],[box.top-y,0,1]].sort((a,b)=>a[0]-b[0]);
          contact(sides[0][1],sides[0][2],radius+sides[0][0],box.bounce,box.kind,t);
        }
      }
      for (const rimX of [level.x-level.rim, level.x+level.rim]) {
        const dx=x-rimX, dy=y-level.y, distance=Math.hypot(dx,dy);
        if(distance<radius+rimRadius) contact(distance>1e-10?dx/distance:0,distance>1e-10?dy/distance:1,radius+rimRadius-distance,.68,'rim',t);
      }
    }
    if(y<radius) { contact(0,1,radius-y,.48,'floor',t); y=radius; vx*=.995; if(Math.abs(vy)<.25)vy=0; }
    if(x<-.5)contact(1,0,-.5-x,.5,'boundary',t);
    if(x>15.8)contact(-1,0,x-15.8,.5,'boundary',t);
    // Only a downward crossing through the opening scores, once per shot.
    if(!success&&!dead&&oldY>level.y&&y<=level.y&&vy<0) {
      const crossX=oldX+(x-oldX)*(oldY-level.y)/(oldY-y);
      if(Math.abs(crossX-level.x)<=level.rim-radius-rimRadius) {
        success=true; scoredAt=t; end=crossX;
        perfect=!bank&&!rimHit&&!deflected&&Math.abs(crossX-level.x)<.12;
        vx*=.18;
      }
    }
    if(dead&&!success)end=Math.min(end,Math.max(.001,x));
    // since는 득점 이후 흐른 시간이다. 연출이 프레임마다 스스로 나이를 알 수 있어야
    // 골 순간에만 반응하고 사라진다. 아직 안 들어갔으면 -1.
    if(record&&step%4===0)frames.push({t,x,y,net:success?Math.sin((t-scoredAt)*17)*Math.exp(-(t-scoredAt)*2.8):0,scored:success,since:success?t-scoredAt:-1});
    if(!record&&(success||dead))break;
    settled=y===radius&&Math.abs(vy)<.25?settled+1:0;
    if(settled>240)break;
  }
  return {success,perfect,deflected,end,bank,rimHit,frames,contacts,reason:success?'':'골대를 통과하지 못했어요. 꼭짓점을 조절해 보세요.'};
}

// 공이 바닥에 내려앉은 뒤로도 매 스텝 접촉이 쌓여서, 한 번의 슛에 바닥 접촉만
// 200개가 넘는다. 벽·림·백보드는 다가올 때만 기록되므로 충돌마다 한 번뿐이다.
// 연출에 쓸 것은 슛의 성패를 가른 그 한 번들이다.
export function impactPoints(contacts) {
  return contacts.filter(hit => hit.kind !== 'floor' && hit.kind !== 'boundary');
}

export function evaluate(a,b,level) { return simulateShot(a,b,level,false); }
export function animateShot(a,b,level) { return simulateShot(a,b,level).frames; }
