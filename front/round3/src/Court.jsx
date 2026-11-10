import { useEffect, useRef } from 'react';
import { height, radius, rimRadius, defenderBox } from './physics';
import { drawShooter } from './shooter';

const scale = 49, ox = 150, oy = 461;
const X = x => ox + x * scale;
// Leave headroom for randomized ceilings (up to 8.4) and a vertex at y=9.
const verticalScale = 40;
const Y = y => oy - y * verticalScale;
const gymBackground = new Image();
gymBackground.src = '/basketball-bg.webp';

function draw(ctx, { level, a, b, valid, ball, contacts = [], history, grid, defenderTime = 0 }) {
  const rect = (x, y, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
  const line = (x, y, xx, yy, color, width = 1) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(xx, yy); ctx.stroke();
  };
  const text = (value, x, y, color = '#fffbea', size = 12) => {
    ctx.fillStyle = color; ctx.font = `600 ${size}px monospace`; ctx.fillText(value, x, y);
  };
  ctx.clearRect(0, 0, 960, 500);
  if (gymBackground.complete && gymBackground.naturalWidth) {
    ctx.drawImage(gymBackground, 0, 0, 960, 500);
  } else {
  rect(0, 0, 960, 440, '#e5f5ff');
  for (let y = 15; y < 350; y += 32) {
    line(0, y, 960, y, '#769b9520');
    for (let x = (y % 2) * 40; x < 960; x += 80) line(x, y, x, y + 32, '#769b951a');
  }
  // Clerestory windows and structural columns establish the indoor gym.
  for (let i = 0; i < 5; i++) {
    const x = 45 + i * 194;
    rect(x, 34, 144, 85, '#193d57'); rect(x + 5, 39, 134, 75, '#29b0ff');
    rect(x + 18, 49, 32, 12, '#fffbea'); rect(x + 26, 43, 16, 6, '#fffbea');
    rect(x + 5, 98, 134, 16, '#54cc52');
    line(x + 72, 39, x + 72, 114, '#769896', 4); line(x + 5, 76, x + 139, 76, '#769896', 3);
    ctx.fillStyle = '#fffde520'; ctx.beginPath(); ctx.moveTo(x + 5, 119); ctx.lineTo(x + 139, 119); ctx.lineTo(x + 225, 433); ctx.lineTo(x - 65, 433); ctx.fill();
  }
  rect(0, 0, 960, 12, '#245678');
  for (const x of [17, 317, 617, 917]) { rect(x, 0, 9, 365, '#6e9395'); line(x, 12, x + 95, 0, '#285477', 5); }
  rect(0, 298, 960, 9, '#29b0ff'); rect(0, 307, 960, 6, '#fffbea'); rect(0, 313, 960, 119, '#247a38');
  for (let x = 0; x < 960; x += 64) { rect(x + 3, 324, 58, 103, '#54cc52'); line(x + 5, 326, x + 59, 326, '#c7ffb5', 2); }
  rect(360, 155, 192, 84, '#15588b'); rect(368, 163, 176, 68, '#17664f');
  text('MATH ATHLETICS', 382, 187, '#f0f4d8', 17); text('HOME OF THE', 408, 207, '#b1d9c0', 10); text('PARABOLAS', 400, 224, '#f0f4d8', 16);
  for (const x of [230, 665]) {
    ctx.fillStyle = '#155b93'; ctx.beginPath(); ctx.moveTo(x, 144); ctx.lineTo(x + 42, 144); ctx.lineTo(x + 42, 217); ctx.lineTo(x + 21, 232); ctx.lineTo(x, 217); ctx.fill();
    text('MC', x + 9, 173, '#e2f2da', 16); text('26', x + 12, 201, '#8ed0ac', 14);
  }
  rect(0, 432, 960, 68, '#d7b67e');
  for (const y of [437,444,454,468,487]) line(0,y,960,y,'#97734345');
  for(let x=-960;x<1920;x+=120) {
    line(480+(x-480)*.45,433,x,500,'#97734335');
  }
  line(0, 434, 960, 434, '#f4f1d5', 4); line(0, 487, 960, 487, '#f7f3d9', 3);
  ctx.strokeStyle = '#f7f3d9'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(X(level.x), oy, 90, 22, 0, 0, Math.PI * 2); ctx.stroke();
  }
  if (grid) {
    for (let x = 0; x <= 15; x++) { line(X(x), 63, X(x), oy, '#ffffff35'); if (x % 2 === 0) text(String(x), X(x) - 4, oy + 20); }
    for (let y = 0; y <= 9; y++) { line(ox, Y(y), 918, Y(y), '#ffffff35'); text(String(y), ox - 23, Y(y) + 4); }
    text('y', ox - 23, 60); text('x', 927, oy + 4);
  }
  for (const box of level.obstacles) {
    const top = Math.max(17, Y(box.top)), bottom = Y(box.bottom);
    const left = X(box.x), width = box.width * scale;
    // A light halo separates obstacles from the gym's dark structural columns.
    rect(left - 4, top - 4, width + 8, bottom - top + 8, '#fffbea');
    rect(left, top, width, bottom - top, '#193d57');
    rect(left + 3, top + 3, width - 6, bottom - top - 6, '#f5b731');
    ctx.save();
    ctx.beginPath(); ctx.rect(left + 3, top + 3, width - 6, bottom - top - 6); ctx.clip();
    for (let y = top - width; y < bottom + width; y += 28) {
      line(left, y, left + width, y + width, '#493b25', 9);
    }
    ctx.restore();
    if (box.bottom > 0) {
      rect(X(box.x), bottom - 8, box.width * scale, 8, '#ffd15c');
      for (let x = X(box.x) + 4; x < X(box.x + box.width) - 5; x += 14) line(x, bottom - 7, x + 5, bottom - 1, '#193d57', 3);
      rect(X(box.x) - 4, bottom + 4, 124, 23, '#193d57');
      text(`CEILING y=${box.bottom}`, X(box.x) + 2, bottom + 20, '#fffbea', 12);
    } else {
      rect(left, top, width, 6, '#ffed91');
      const label = `WALL y=${box.top}`;
      const labelWidth = 142, labelX = left + width / 2 - labelWidth / 2;
      rect(labelX - 2, top - 37, labelWidth + 4, 30, '#fffbea');
      rect(labelX, top - 35, labelWidth, 26, '#193d57');
      text(label, labelX + 8, top - 16, '#fffbea', 16);
      line(left + width / 2, top - 9, left + width / 2, top, '#193d57', 3);
    }
  }
  const trajectory = (shot, color, dashed = false) => {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 12, 960, oy-12); ctx.clip();
    ctx.beginPath(); ctx.strokeStyle = color; ctx.lineWidth = dashed ? 3 : 2; ctx.setLineDash(dashed ? [5, 7] : []);
     for (let x = 0; x <= shot.end; x += .025) { const y = height(x, shot.a, shot.b); if (!x) ctx.moveTo(X(x), Y(y)); else ctx.lineTo(X(x), Y(y)); }
    ctx.stroke(); ctx.restore();
  };
   for (const shot of history) {
     ctx.beginPath(); ctx.strokeStyle='#ba615f99'; ctx.lineWidth=2;
     for (const [i,frame] of shot.frames.entries()) {
       if(i===0)ctx.moveTo(X(frame.x),Y(frame.y)); else ctx.lineTo(X(frame.x),Y(frame.y));
     }
     ctx.stroke();
     const {x,y}=shot.frames.at(-1);
     text('×', X(x) - 5, Y(y) + 5, '#ad4945', 20);
   }
  if (valid) {
    trajectory({ a, b, end: level.preview }, '#f8ffe6', true);
    const p = -b / (2 * a), q = height(p, a, b);
    if (Y(q) > 18) {
      line(X(p) - 12, Y(q), X(p) + 12, Y(q), '#193d57', 8);
      line(X(p), Y(q) - 12, X(p), Y(q) + 12, '#193d57', 8);
      line(X(p) - 12, Y(q), X(p) + 12, Y(q), '#ffeb3b', 4);
      line(X(p), Y(q) - 12, X(p), Y(q) + 12, '#ffeb3b', 4);
      const labelX = Math.min(X(p) + 18, 812), labelY = Math.max(Y(q) - 32, 18);
      rect(labelX - 4, labelY - 2, 134, 26, '#193d57');
      text(`(${p.toFixed(1)}, ${q.toFixed(1)})`, labelX + 2, labelY + 17, '#fffbea', 16);
    }
  }
   for (const [index, defender] of (level.defenders || []).entries()) {
     const box=defenderBox(defender,defenderTime);
     // A handful of fading full-body outlines keeps the motion readable.
     ctx.save();
     ctx.strokeStyle='#fffbea';ctx.lineWidth=1.5;ctx.lineJoin='round';
     for(let age=.84;age>.1;age-=.14) {
       if(defenderTime<age)continue;
       const past=defenderBox(defender,defenderTime-age);
        const px=X(past.x+past.width/2), py=Y(past.bottom);
        const ph=(past.top-past.bottom)*verticalScale, pw=past.width*scale;
        ctx.globalAlpha=(1-age/.9)*.25;
        ctx.beginPath();
        const outline=[[-.54,0],[-.51,.83],[-.51,1],[-.29,1],[-.29,.83],[-.3,.72],
          [-.32,.88],[.32,.88],[.3,.72],[.29,.83],[.29,1],[.51,1],[.51,.83],
          [.54,.68],[.42,.33],[.49,.04],[.64,.04],[.64,-.01],[.18,-.01],
          [.06,.31],[-.06,.31],[-.18,-.01],[-.57,-.01],[-.57,.04],[-.49,.04],[-.42,.33],[-.54,.68]];
        outline.forEach(([dx,dy],i)=>i?ctx.lineTo(px+dx*pw,py-dy*ph):ctx.moveTo(px+dx*pw,py-dy*ph));
        ctx.closePath();ctx.stroke();
     }
     ctx.restore();
     const cx=X(box.x+box.width/2), feet=Y(box.bottom), top=Y(box.top);
     const h=feet-top, w=box.width*scale;
     ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
     ctx.fillStyle='#173b5f30';ctx.beginPath();ctx.ellipse(cx,oy+3,w*.75,5,0,0,Math.PI*2);ctx.fill();
     // Raised hands, head, torso and split stance fill the blocking silhouette.
     line(cx-w*.2,feet-h*.35,cx-w*.35,feet-4,'#173b5f',w*.28);
     line(cx+w*.2,feet-h*.35,cx+w*.35,feet-4,'#173b5f',w*.28);
     line(cx-w*.48,feet-3,cx-w*.12,feet-3,'#fffbea',6);
     line(cx+w*.2,feet-3,cx+w*.55,feet-3,'#fffbea',6);
     rect(cx-w*.42,feet-h*.7,w*.84,h*.37,'#bc4f39');
     rect(cx-w*.42,feet-h*.38,w*.84,5,'#ffd15c');
     ctx.fillStyle='#dba67c';ctx.beginPath();ctx.roundRect(cx-w*.3,feet-h*.87,w*.6,h*.16,5);ctx.fill();
     rect(cx-w*.32,feet-h*.88,w*.64,7,'#233e44');
     for(const side of [-1,1]) {
       line(cx+side*w*.35,feet-h*.68,cx+side*w*.4,feet-h*.83,'#dba67c',8);
       line(cx+side*w*.4,feet-h*.83,cx+side*w*.4,top+3,'#dba67c',7);
     }
     text(String(index+11),cx-9,feet-h*.49,'#fffbea',16);
     text(`수비 ${index+1}`,cx-25,top-12,'#fffbea',12);
     ctx.restore();
   }
   const hx = X(level.x), hy = Y(level.y);
   ctx.fillStyle='#173b5f30';ctx.beginPath();ctx.ellipse(hx+49,oy+3,28,7,0,0,Math.PI*2);ctx.fill();
   rect(hx+27,oy-4,44,7,'#193d57');
   rect(hx + 45, hy - 66, 8, oy - hy + 66, '#215876'); rect(hx + 32, Y(level.y + 75 / scale), 12, 86 * verticalScale / scale, '#f5f7e9'); rect(hx + 35, hy - 36, 5, 30, '#256da4');
   const sway = (ball?.net || 0) * 12, stretch = Math.abs(ball?.net || 0) * 14;
   for (let i = 0; i < 5; i++) line(hx + level.rim * scale * (-1 + i / 2), hy, hx - 17 + i * 8.5 + sway, hy + 35 + stretch, '#f8fff2', 2);
   line(hx - 22 + sway / 2, hy + 17 + stretch / 2, hx + 22 + sway / 2, hy + 17 + stretch / 2, '#f8fff2', 2); text(`TARGET (${level.x}, ${level.y})`, hx - 86, hy - 91, '#fffbea', 12);
   // Place the foreground athlete so the fully extended release hand meets
   // the court's (0, 2) release point, without changing the shot equation.
   ctx.save();ctx.translate(45,148);ctx.scale(.7,.7);
   const localHand = drawShooter(ctx, ball?.shotTime ?? -1, radius * scale / .7);
   ctx.restore();
   const hand = {x:45+localHand.x*.7,y:148+localHand.y*.7};
   text('(0, 2)',56,Y(2)-30,'#fffbea',12);
   const pos = ball || { x: 0, y: 2 };
   const held = !ball || ball.held;
   ctx.save(); ctx.translate(held?hand.x:X(pos.x), held?hand.y:Y(pos.y)); ctx.rotate(pos.x * 2); ctx.fillStyle = '#e99c43'; ctx.strokeStyle = '#754c28'; ctx.lineWidth = 1.8;
   ctx.beginPath(); ctx.ellipse(0, 0, radius * scale, radius * verticalScale, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  line(-9, 0, 9, 0, '#754c28', 1.5); line(0, -9, 0, 9, '#754c28', 1.5); ctx.restore();
   ctx.strokeStyle='#df814080'; ctx.lineWidth=1;
   ctx.beginPath();ctx.ellipse(hx,hy,level.rim*scale,4,0,0,Math.PI*2);ctx.stroke();
   for(const side of [-1,1]) {
     ctx.fillStyle='#df8140';ctx.beginPath();
     ctx.ellipse(hx+side*level.rim*scale,hy,rimRadius*scale,rimRadius*verticalScale,0,0,Math.PI*2);ctx.fill();
   }
   // contacts에는 충돌 좌표와 법선이 이미 들어 있다. 좌표를 다시 구할 것 없이
   // 맞은 자리에서 맞은 방향으로 튀긴다. ball.t가 지금 재생 중인 비행 시각이다.
   if (ball) for (const hit of contacts) {
     const age = ball.t - hit.t;
     if (age < 0 || age > .4) continue;
     const step = Math.floor(age * 24);
     // 법선은 월드 좌표다. 가로 49 / 세로 40 배율을 먹여야 화면에서 같은 방향이 된다.
     let dirX = hit.nx * scale, dirY = -hit.ny * verticalScale;
     const length = Math.hypot(dirX, dirY) || 1;
     dirX /= length; dirY /= length;
     const distance = 8 + step * 5.5, size = Math.max(3, 8 - step);
     ctx.save();
     ctx.globalAlpha = 1 - age / .4;
     ctx.fillStyle = hit.kind === 'wall' ? '#f5b731' : '#df8140';
     for (const spread of [-1, -.66, -.33, 0, .33, .66, 1]) {
       const sx = dirX * Math.cos(spread) - dirY * Math.sin(spread);
       const sy = dirX * Math.sin(spread) + dirY * Math.cos(spread);
       ctx.fillRect(X(hit.x) + sx * distance - size / 2, Y(hit.y) + sy * distance - size / 2, size, size);
     }
     ctx.restore();
   }
   // 골 순간에만, 그리고 잠깐만. 예전처럼 라운드가 끝날 때까지 박스를 띄워 두면
   // 300점짜리 순간과 100점짜리 순간이 화면에서 구분되지 않는다.
   const since = ball?.since ?? -1;
   if (since >= 0) {
     // 12fps 계단. 캔버스가 pixelated라 매끈한 원형 링은 혼자 겉돈다.
     const step = Math.floor(since * 12);
     // 배너와 같은 초록. 흰색은 연한 하늘색 체육관 벽에서 거의 안 보인다.
     ctx.save(); ctx.strokeStyle = '#126249'; ctx.lineWidth = 4;
     for (const delay of [0, 2, 4]) {
       const age = step - delay;
       if (age < 0 || age > 7) continue;
       const r = 12 + age * 9;
       ctx.globalAlpha = 1 - age / 8;
       ctx.strokeRect(hx - r, hy - r * .8, r * 2, r * 1.6);
     }
     ctx.restore();
     if (since < 1.1) { rect(342, 84, 257, 56, '#126249'); text('GOAL! NICE SHOT.', 360, 120, '#e8ffc8', 22); }
   }
}

export default function Court(props) {
   const ref = useRef(null);
   const latest = useRef(props);
   latest.current = props;
   useEffect(() => {
     const ctx = ref.current.getContext('2d');
    // Render sharply at device resolution without changing physics coordinates.
    const ratio = Math.max(1, window.devicePixelRatio || 1);
    ref.current.width = 960 * ratio;
    ref.current.height = 500 * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingEnabled = false;
     let animation;
     function frame(now) {
       draw(ctx, {...latest.current, defenderTime: Math.max(0,(now-latest.current.clock.current)/1000)});
       animation=requestAnimationFrame(frame);
     }
     animation=requestAnimationFrame(frame);
     return () => cancelAnimationFrame(animation);
   }, []);
  function aimAt(event) {
    if (!props.onAim) return;
    const box = event.currentTarget.getBoundingClientRect();
    const fit = Math.min(box.width / 960, box.height / 500);
    const x = (event.clientX - box.left - (box.width - 960 * fit) / 2) / fit;
    const y = (event.clientY - box.top - (box.height - 500 * fit) / 2) / fit;
    props.onAim((x - ox) / scale, (oy - y) / verticalScale);
  }
  const drag = props.onAim ? {
    style: { touchAction: 'none', cursor: 'grab' },
    onPointerDown: event => {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      aimAt(event);
    },
    onPointerMove: event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) aimAt(event); },
    onPointerUp: event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    },
    onPointerCancel: event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    },
  } : {};
  return <canvas ref={ref} {...drag} width="480" height="250" aria-label={`학교 체육관 옆면. 골대 (${props.level.x}, ${props.level.y}), 출발점 (0, 2). 코트를 누르거나 드래그하여 꼭짓점을 조절할 수 있습니다. 점선은 예상 궤적입니다.`} />;
}
