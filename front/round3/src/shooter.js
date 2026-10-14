export const releaseTime = .58;

// Side-view key poses: gather, dip, set, release, follow-through, landing.
const poses = [
  [0, 0, 0, 0, 137, 404, 132, 425],
  [.26, 20, 0, 5, 134, 410, 128, 438],
  [.38, 12, 2, 4, 140, 365, 133, 405],
  [.58, 0, 24, 6, 150, 293, 141, 329],
  [.72, 0, 34, 7, 153, 281, 143, 317],
  [.94, 0, 22, 9, 155, 294, 145, 330],
  [1.12, 0, 5, 9, 154, 316, 144, 350],
  [1.28, 13, 0, 9, 151, 381, 137, 405],
  [1.65, 0, 0, 0, 137, 404, 132, 425],
];

export function drawShooter(ctx, time, ballRadius) {
  const t = Math.max(0, time);
  let first = poses[0], last = poses[0];
  for (let i = 1; i < poses.length; i++) {
    first = poses[i-1]; last = poses[i];
    if (t <= last[0]) break;
  }
  const progress = Math.max(0, Math.min(1, (t-first[0])/(last[0]-first[0])));
  const ease = progress*progress*(3-2*progress);
  const [,dip,jump,lean,bx,by,ex,ey] = first.map((v,i)=>v+(last[i]-v)*ease);
  const hip = [108+lean,425+dip-jump], shoulder = [110+lean,382+dip-jump];
  const stroke = (points,color,width) => {
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  };
  const limb = (points,color,width) => {stroke(points,'#16354a',width+3);stroke(points,color,width);};
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  ctx.fillStyle='#173b5f30';ctx.beginPath();ctx.ellipse(111+lean,487,29-jump*.25,5,0,0,Math.PI*2);ctx.fill();
  for(const side of [-1,1]) {
    const ankle=[108+side*16+lean*.4,479-jump];
    limb([[hip[0]+side*9,hip[1]],[108+side*14+dip*.8,452+dip*.35-jump],ankle],'#dba67c',10);
    stroke([[hip[0]+side*9,hip[1]],[108+side*13+dip*.4,443+dip*.4-jump]],'#155b93',16);
    stroke([[ankle[0]-4,ankle[1]+2],[ankle[0]+12,ankle[1]+2]],'#16354a',11);
    stroke([[ankle[0]-4,ankle[1]],[ankle[0]+12,ankle[1]]],'#fffbea',7);
  }
  limb([[shoulder[0]-10,shoulder[1]+4],[ex-12,ey+3],[bx-10,by+4]],'#b98260',8);
  ctx.fillStyle='#125c96';ctx.beginPath();
  ctx.moveTo(shoulder[0]-19,shoulder[1]-4);ctx.lineTo(shoulder[0]+17,shoulder[1]-4);
  ctx.lineTo(hip[0]+20,hip[1]+3);ctx.lineTo(hip[0]-20,hip[1]+3);ctx.closePath();ctx.fill();
  stroke([[shoulder[0]-14,shoulder[1]],[hip[0]-15,hip[1]-4]],'#54ccae',3);
  stroke([[hip[0]-18,hip[1]],[hip[0]+18,hip[1]]],'#54ccae',5);
  ctx.fillStyle='#fffbea';ctx.font='bold 17px monospace';ctx.fillText('07',shoulder[0]-10,shoulder[1]+27);
  stroke([[shoulder[0],shoulder[1]-5],[shoulder[0]+1,shoulder[1]-14]],'#dba67c',12);
  ctx.fillStyle='#dba67c';ctx.beginPath();ctx.roundRect(shoulder[0]-13,shoulder[1]-37,27,28,7);ctx.fill();
  ctx.fillStyle='#233e44';ctx.beginPath();ctx.roundRect(shoulder[0]-15,shoulder[1]-39,29,12,5);ctx.fill();
  stroke([[shoulder[0]-13,shoulder[1]-25],[shoulder[0]+12,shoulder[1]-25]],'#fffbea',3);
  ctx.fillStyle='#233e44';ctx.fillRect(shoulder[0]+8,shoulder[1]-21,3,3);
  const released = t>=releaseTime&&t<1.28;
  const hand=[bx-2,by+ballRadius*.7];
  limb([[shoulder[0]+13,shoulder[1]+3],[ex,ey],hand],'#e6ae82',9);
  stroke([[ex+(hand[0]-ex)*.78,ey+(hand[1]-ey)*.78],hand],'#fffbea',10);
  stroke([hand,[hand[0]+8,hand[1]+(released?9:-5)]],'#e6ae82',5);
  ctx.restore();
  return {x:bx,y:by};
}
