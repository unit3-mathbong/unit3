export const radius = .19;
export const rounds = [
    { x:9, y:3.5, rim:.62, preview:9, name:'수비벽 너머', obstacles:[{ x:4, width:.6, bottom:0, top:4.8 }] },
    { x:11, y:4.5, rim:.54, preview:6, name:'높이의 딜레마', obstacles:[{ x:4, width:.6, bottom:0, top:5.2 }, { x:6, width:2, bottom:7.2, top:Infinity }] },
    { x:13, y:4, rim:.46, preview:4, name:'마지막 틈새', obstacles:[{ x:5, width:.6, bottom:0, top:5.6 }, { x:7, width:2, bottom:7.3, top:Infinity }, { x:10, width:.6, bottom:0, top:4.9 }] },
  ];
export const height = (x,a,b) => a*x*x+b*x+2;
  function collision(a,b,box,limit) {
    // Expand the rectangle by the ball radius, then solve every boundary crossing.
    const left=Math.max(0,box.x-radius),right=Math.min(limit,box.x+box.width+radius);
    if(left>right)return Infinity;
    const low=box.bottom-radius,high=box.top+radius;
    const candidates=[left,right];
    for(const y of [low,high]) {
      const d=b*b-4*a*(2-y);
      if(d>=0)candidates.push((-b-Math.sqrt(d))/(2*a),(-b+Math.sqrt(d))/(2*a));
    }
    return Math.min(...candidates.filter(x=>x>=left&&x<=right&&height(x,a,b)>=low-1e-8&&height(x,a,b)<=high+1e-8));
  }
export function evaluate(a,b,level) {
    const d=b*b-4*a*(2-level.y);
    const crossing=d>=0?(-b-Math.sqrt(d))/(2*a):Infinity;
    const ground=(-b-Math.sqrt(b*b-4*a*2))/(2*a);
    const inRim=crossing>0&&Math.abs(crossing-level.x)<=level.rim-radius;
    const limit=Math.min(ground,15.5,inRim?crossing:Infinity);
    const blockers=level.obstacles.map(box=>({x:collision(a,b,box,limit),reason:box.bottom===0?'수비벽에 막혔어요. 벽 위치에서 공의 높이를 높여보세요.':'천장에 부딪혔어요. 꼭짓점의 높이를 낮춰보세요.'}));
    blockers.push({x:collision(a,b,{x:level.x+32/49,width:12/49,bottom:level.y-11/49,top:level.y+75/49},limit),reason:'백보드에 부딪혔어요. 더 일찍 하강하는 궤적이 필요해요.'});
    blockers.sort((a,b)=>a.x-b.x);
    if(Number.isFinite(blockers[0].x))return {success:false,end:blockers[0].x,reason:blockers[0].reason};
    if(inRim)return {success:true,end:crossing,reason:'',perfect:Math.abs(crossing-level.x)<.12};
    return {success:false,end:limit,reason:d<0?'골대 높이에 도달하지 못했어요.':crossing<level.x?'슛이 짧았어요. 사거리를 늘려보세요.':'슛이 길었어요. 사거리를 줄여보세요.'};
  }
